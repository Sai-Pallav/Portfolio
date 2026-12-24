// Plain values, apart from the layout maths so the saved config can be read without the wall.

export const CHEVRON_ROWS = 7
export const CHEVRON_COLUMNS = 3
export const CHEVRON_COUNT = CHEVRON_ROWS * CHEVRON_COLUMNS

/**
 * The only parameters of the arrangement. Lengths are multiples of cubeSize, angles are degrees.
 * restZ is the depth of the cube centre. A tilted cube reaches about 0.82 forward of its centre, so
 * it stays behind the closed wall. Turning tiles stay in front of it, see cubeMotion.js. The depth
 * has no visible effect on size or spacing: projectChevron compensates exactly.
 *
 * The slope: rowPitch / chevronStepX = tan(53 degrees). The wave that opens the wall runs at 45 degrees, so
 * a smaller angle follows it more closely, but at 45 each row would step in by a whole column and the
 * zigzag between the rows would be lost.
 *
 * The rhythm: the rows sit at 0, 1, 2, 3, 2, 1, 0 equal steps and the lower half mirrors the upper one.
 * The row pitch makes the clear space between rows equal to that between columns, about 0.49.
 *
 * The pitches belong to the resting tilt as projected. Much closer centres would leave the cubes no
 * room to shift under the cursor, see measureSwayRoom. The size of the cubes follows from
 * these defaults, not from the current values, so changing the spacing never resizes them.
 */
export const DEFAULT_CHEVRON = {
  originX: 0,
  originY: 0,
  colPitch: 2,
  rowPitch: 1.91,
  chevronStepX: 1.44,
  cubeScale: 1,
  restZ: -1.3,
  restRotX: 41,
  restRotY: -17,
  restRotZ: 0,
}

/** @typedef {typeof DEFAULT_CHEVRON} ChevronParams */

/** @param {number} row 0 is the top row @param {'X' | 'Y'} axis @returns {string} */
export function rowOffsetKey(row, axis) {
  return `row${row + 1}${axis}`
}

/**
 * Shift of each whole row from its place in the chevron, in multiples of cubeSize: row1X, row1Y, ...
 * @type {Record<string, number>}
 */
export const DEFAULT_ROW_OFFSETS = Object.fromEntries(
  Array.from({ length: CHEVRON_ROWS }, (_, row) => [[rowOffsetKey(row, 'X'), 0], [rowOffsetKey(row, 'Y'), 0]]).flat(),
)
