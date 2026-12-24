// Parametric resting layout for the desktop About wall: a 7-row, 3-column `>` chevron.
//
// Everything is computed in CSS pixels as seen on screen, in units of one shared cubeSize, and
// only then projected to world units at the shared resting depth. A row can be shifted as a whole, but
// no cube has its own offset, scale, depth or rotation, so the spacing within a row cannot drift.

import { cameraDistance } from './camera'
import { CHEVRON_COLUMNS, CHEVRON_COUNT, CHEVRON_ROWS, DEFAULT_CHEVRON, rowOffsetKey } from './chevronDefaults'

const APEX_ROW = (CHEVRON_ROWS - 1) / 2

/** Least clear space above and below the arrangement, in cubeSize units. */
const EDGE = 0.25
/** Clear space kept at the left page edge, in cubeSize units. */
const PAGE_EDGE = 0.15
/**
 * Fade at the top and bottom of the section when it crops the outer rows: its length relative to the part
 * cut off, so barely cropped cubes are barely dimmed, and the longest it gets, in cubeSize units.
 */
const EDGE_FADE_RATIO = 4
const EDGE_FADE = 0.9
/** Least clear space between the apex row and the portrait, in cubeSize units. */
const PORTRAIT_CLEARANCE = 0.4
/** Cost that makes portrait cells a last resort as start cells. */
const PORTRAIT_CELL_COST = 1e9
/** Cost of each wave step a tile would hold up the haze, in squared pixels: avoided at any distance. */
const LATE_COST = 1e7
const DEG_TO_RAD = Math.PI / 180

/** @typedef {import('./chevronDefaults').ChevronParams} ChevronParams */
/** @typedef {{ x: number, y: number, width: number, height: number }} Rect */

/** @param {number} row @returns {number} 0, 1, 2, 3, 2, 1, 0 */
export function rowStepsFromEdge(row) {
  return APEX_ROW - Math.abs(row - APEX_ROW)
}

/**
 * On-screen half extents of a unit cube rotated by Ry * Rx * Rz.
 * @param {ChevronParams} params
 */
function silhouetteHalfExtents({ restRotX, restRotY, restRotZ }) {
  const cx = Math.cos(restRotX * DEG_TO_RAD)
  const sx = Math.sin(restRotX * DEG_TO_RAD)
  const cy = Math.cos(restRotY * DEG_TO_RAD)
  const sy = Math.sin(restRotY * DEG_TO_RAD)
  const cz = Math.cos(restRotZ * DEG_TO_RAD)
  const sz = Math.sin(restRotZ * DEG_TO_RAD)
  return {
    x: (Math.abs(cy * cz + sy * sx * sz) + Math.abs(sy * sx * cz - cy * sz) + Math.abs(sy * cx)) / 2,
    y: (Math.abs(cx * sz) + Math.abs(cx * cz) + Math.abs(sx)) / 2,
  }
}

/**
 * Screen-space chevron. The first cube of the outer rows is centred on the left edge of the copy, on every
 * screen. cubeSize is the largest with which the default arrangement fits between the page edge
 * and the portrait and in the visible height, so every gap scales with it.
 *
 * @param {{ width: number, height: number, viewportHeight?: number, copy: Rect }} layout
 * @param {Rect} portraitRect
 * @param {ChevronParams} params
 * @param {Record<string, number>} rowOffsets see DEFAULT_ROW_OFFSETS
 */
export function computeChevron(layout, portraitRect, params, rowOffsets) {
  const { height, copy } = layout
  // The section can be taller than the screen. The size follows what is actually visible.
  const visibleHeight = Math.min(height, layout.viewportHeight || height)
  const base = DEFAULT_CHEVRON
  const half = silhouetteHalfExtents(base)
  // Distances between the outermost cube centres, in cubeSize units. Taken from the defaults, so changing
  // the spacing moves the cubes without resizing them.
  const spanX = APEX_ROW * base.chevronStepX + (CHEVRON_COLUMNS - 1) * base.colPitch
  const spanY = (CHEVRON_ROWS - 1) * base.rowPitch

  const fitHeight = visibleHeight / (spanY + 2 * (half.y + EDGE))
  const fitPage = copy.x / (half.x + PAGE_EDGE)
  const fitPortrait = (portraitRect.x - copy.x) / (spanX + half.x + PORTRAIT_CLEARANCE)
  const baseSize = Math.max(1, Math.min(fitHeight, fitPage, fitPortrait))

  // Centre of the formation. Scale and pitch changes grow symmetrically around it.
  const centerX = copy.x + (spanX / 2 + params.originX) * baseSize
  const centerY = height / 2 + params.originY * baseSize

  const cubeSize = baseSize * params.cubeScale
  const colPitch = params.colPitch * cubeSize
  const rowPitch = params.rowPitch * cubeSize
  const chevronStepX = params.chevronStepX * cubeSize
  const originX = centerX - (APEX_ROW * chevronStepX + (CHEVRON_COLUMNS - 1) * colPitch) / 2
  const originY = centerY - APEX_ROW * rowPitch

  const x = new Float64Array(CHEVRON_COUNT)
  const y = new Float64Array(CHEVRON_COUNT)
  let top = Infinity
  let bottom = -Infinity
  for (let r = 0; r < CHEVRON_ROWS; r += 1) {
    const rowX = originX + rowStepsFromEdge(r) * chevronStepX + rowOffsets[rowOffsetKey(r, 'X')] * cubeSize
    const rowY = originY + r * rowPitch + rowOffsets[rowOffsetKey(r, 'Y')] * cubeSize
    top = Math.min(top, rowY)
    bottom = Math.max(bottom, rowY)
    for (let c = 0; c < CHEVRON_COLUMNS; c += 1) {
      const i = r * CHEVRON_COLUMNS + c
      x[i] = rowX + c * colPitch
      y[i] = rowY
    }
  }
  const reach = half.y * cubeSize
  const cropped = Math.max(0, reach - top, bottom + reach - height)
  const edgeFade = Math.min(EDGE_FADE * cubeSize, EDGE_FADE_RATIO * cropped)
  return { x, y, cubeSize, edgeFade, colPitch, rowPitch, chevronStepX, originX, originY, centerX, centerY }
}

/** Wave step (top-right -> bottom-left) of a wall cell. @param {number} cell @param {number} columns */
export function cellStep(cell, columns) {
  return Math.floor(cell / columns) + columns - 1 - (cell % columns)
}

/**
 * Wave step of each slot, by where the cube comes to rest on screen.
 *
 * @param {{ columns: number, left: number, top: number, pitch: number }} layout
 * @param {{ x: Float64Array, y: Float64Array }} targets slots on screen
 */
export function restSteps({ columns, left, top, pitch }, targets) {
  return Array.from(targets.x, (x, slot) => (targets.y[slot] - top - (x - left)) / pitch + columns - 1)
}

/**
 * How far a resting cube reaches from its centre along the diagonal of the wave, in wave steps.
 *
 * @param {{ pitch: number }} layout
 * @param {number} cubeSize
 * @param {ChevronParams} params
 */
export function diagonalReach({ pitch }, cubeSize, params) {
  const half = silhouetteHalfExtents(params)
  return (half.x + half.y) * cubeSize / pitch
}

/**
 * Give every chevron slot its own wall tile: near, but turning early enough to be done when the haze gets to
 * the slot. Cells under the portrait are used only if nothing else is left.
 *
 * @param {{ columns: number, rows: number, left: number, top: number, size: number, pitch: number }} layout
 * @param {Rect} portraitRect
 * @param {{ x: Float64Array, y: Float64Array }} targets slots on screen
 * @param {number[]} latest last wave step per slot at which its tile may start to turn
 * @returns {Int32Array} wall cell index per slot, -1 if the wall has fewer cells than slots
 */
export function assignStartCells(layout, portraitRect, targets, latest) {
  const { columns, rows, left, top, size, pitch } = layout
  const cells = columns * rows
  const travel = (/** @type {number} */ slot, /** @type {number} */ cell) => {
    const x = left + (cell % columns) * pitch
    const y = top + Math.floor(cell / columns) * pitch
    const underPortrait = x < portraitRect.x + portraitRect.width && x + size > portraitRect.x &&
      y < portraitRect.y + portraitRect.height && y + size > portraitRect.y
    return (x + size / 2 - targets.x[slot]) ** 2 + (y + size / 2 - targets.y[slot]) ** 2 +
      (underPortrait ? PORTRAIT_CELL_COST : 0) + LATE_COST * Math.max(0, cellStep(cell, columns) - latest[slot])
  }

  const cellOf = new Int32Array(CHEVRON_COUNT).fill(-1)
  const slotOf = new Int32Array(cells).fill(-1)
  for (let slot = 0; slot < CHEVRON_COUNT; slot += 1) {
    let best = -1
    let bestCost = Infinity
    for (let cell = 0; cell < cells; cell += 1) {
      if (slotOf[cell] >= 0) continue
      const value = travel(slot, cell)
      if (value < bestCost) {
        best = cell
        bestCost = value
      }
    }
    if (best < 0) return cellOf
    cellOf[slot] = best
    slotOf[best] = slot
  }

  // Refine the greedy result: move to a free cell or swap with another slot while that helps.
  for (let pass = 0, improved = true; improved && pass < 16; pass += 1) {
    improved = false
    for (let slot = 0; slot < CHEVRON_COUNT; slot += 1) {
      for (let cell = 0; cell < cells; cell += 1) {
        const current = cellOf[slot]
        if (cell === current) continue
        const other = slotOf[cell]
        const before = travel(slot, current) + (other >= 0 ? travel(other, cell) : 0)
        const after = travel(slot, cell) + (other >= 0 ? travel(other, current) : 0)
        if (after >= before - 1e-6) continue
        cellOf[slot] = cell
        slotOf[cell] = slot
        slotOf[current] = other
        if (other >= 0) cellOf[other] = current
        improved = true
      }
    }
  }
  return cellOf
}

/**
 * Project a screen-space chevron to world units at the shared resting depth.
 *
 * Perspective is cancelled twice: positions and scale are multiplied by (d - z) / d, and a small
 * shear around the formation centre removes the parallax between the near and far corners of
 * each cube. All silhouettes are then exact translated copies, so the visible gaps are equal too,
 * not only the centre distances.
 *
 * @param {{ width: number, height: number, size: number }} layout
 * @param {ReturnType<typeof computeChevron>} chevron
 * @param {ChevronParams} params
 */
export function projectChevron(layout, chevron, params) {
  const { width, height, size } = layout
  const distance = cameraDistance(height)
  const z = params.restZ * chevron.cubeSize
  const depthScale = (distance - z) / distance
  const world = (/** @type {number} */ value, /** @type {number} */ eye) => eye + (value - eye) * depthScale
  const x = new Float64Array(CHEVRON_COUNT)
  const y = new Float64Array(CHEVRON_COUNT)
  const shearX = new Float64Array(CHEVRON_COUNT)
  const shearY = new Float64Array(CHEVRON_COUNT)
  for (let i = 0; i < CHEVRON_COUNT; i += 1) {
    x[i] = world(chevron.x[i], width / 2)
    y[i] = world(chevron.y[i], height / 2)
    shearX[i] = (chevron.centerX - chevron.x[i]) / distance
    // Page y points down, world y points up.
    shearY[i] = (chevron.y[i] - chevron.centerY) / distance
  }
  return { x, y, z, shearX, shearY, scale: chevron.cubeSize * depthScale / size }
}
