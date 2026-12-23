// Plain values, apart from the layout maths so the saved config can be read without the wall.

export const CHEVRON_ROWS = 7
export const CHEVRON_COLUMNS = 3
export const CHEVRON_COUNT = CHEVRON_ROWS * CHEVRON_COLUMNS

/**
 * The only parameters of the arrangement. Lengths are multiples of cubeSize, angles are degrees.
 * restZ is the depth of the cube centre. A tilted cube reaches about 0.82 forward of its centre, so
 * it stays behind the closed wall. Turning tiles stay in front of it, see cubeMotion.js. The depth
 * has no visible effect on size or spacing: projectChevron compensates exactly.
 */
export const DEFAULT_CHEVRON = {
  originX: 0,
  originY: 0,
  colPitch: 2.1,
  rowPitch: 1.75,
  chevronStepX: 1,
  cubeScale: 1,
  restZ: -1.3,
  restRotX: 41,
  restRotY: -17,
  restRotZ: 0,
}

/** @typedef {typeof DEFAULT_CHEVRON} ChevronParams */
