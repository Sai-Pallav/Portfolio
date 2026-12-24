// Pure motion model for one cube of the About wall. Every output is a deterministic function
// of normalized turn time `t` (0 -> 1), so scrubbing forward or backward is strictly reversible.
//
// A closed tile is a CLOSED_DEPTH thick slab whose front face lies on the wall plane (z = 0), so no
// side face can show. From there the two kinds of cube use separate depth lanes, which is what
// makes collisions impossible rather than hidden:
//   1. Turning tiles rise until even their bounding sphere is in front of the wall, turn 180 deg
//      there, and land flush again. Portrait tiles then seal their seams, the others dissolve.
//   2. Resting cubes move back behind the wall (`recede`, ease-out) and slide to their slot on the way
//      (`slide`). They arrive early and finish tilting there (`settle`), as the tiles turn in place.
//
// Moving in depth would also move a cube across the screen, away from the centre of the section or
// towards it. perspectivePull tells how far, so the wall can cancel it on every frame.

/** Total turn in degrees for flipping cubes: face 1 (front) -> face 2 (back). */
export const END_YAW = -180

/**
 * Peak forward pitch in degrees, and edge length while turning. Diagonal neighbours turn at the same
 * moment; they clear each other at every yaw as long as cos(PITCH_PEAK) * pitch / size > TURN_SCALE.
 */
const PITCH_PEAK = 26
const TURN_SCALE = 0.9
/** Centre height while turning, in tile edges: the bounding-sphere radius of the turning cube. */
const TURN_HEIGHT = (TURN_SCALE * Math.sqrt(3)) / 2

/** Thickness of a closed tile as a fraction of its edge. */
export const CLOSED_DEPTH = 0.04
/** Turn time at which a tile has grown to full depth. Rotation starts here. */
const DEPTH_END = 0.18
/** Turn time at which tiles have finished turning and resting cubes have settled, so both move alike. */
const SPIN_END = 0.65
/**
 * Flush with the wall again. No later than SEQUENCE_SPACING - START_JITTER, when the next tile rises: at
 * different heights the two are pulled in by different amounts, see perspectivePull, and would touch.
 */
const LAND_END = 0.76
/** A landed tile rests for a moment, then closes its seams or dissolves. */
const SEAL_START = 0.88
const FADE_END = 0.99
/**
 * Turn time at which a resting cube has reached its slot. From then on it is held by its centre instead of
 * its front, so it does not drift any more.
 */
const SLIDE_END = 0.4

/** Tiles one step apart start this share of a turn apart, so one has landed before the next turns. */
export const SEQUENCE_SPACING = 0.78
/** Per-cube start jitter kept well inside the spacing margin. */
export const START_JITTER = 0.02

/** Share of a turn by which resting cubes trail the tiles of their wave step. 0: both respond together. */
export const REST_DELAY = 0

/** @param {number} a @param {number} b @param {number} x */
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function createCubeState() {
  return { yaw: 0, pitch: 0, lift: 0, scale: 1, depth: CLOSED_DEPTH, alpha: 1, seal: 0, recede: 0, shrink: 0, slide: 0, settle: 0, grow: 0, face: 1 }
}

/**
 * @param {number} t normalized turn time (0 -> 1)
 * @param {ReturnType<typeof createCubeState>} out `lift` raises the tile, in edges; `scale` keeps its centre;
 *   `face` is 1 while the front has to stay in place on screen and 0 while the centre has to
 */
export function turningState(t, out) {
  const raised = smooth(0, DEPTH_END, t) * (1 - smooth(SPIN_END, LAND_END, t))
  const turn = smooth(DEPTH_END, SPIN_END, t)
  out.yaw = END_YAW * turn
  const swing = Math.sin(Math.PI * turn)
  out.pitch = PITCH_PEAK * swing
  out.face = 1 - swing
  out.scale = 1 + (TURN_SCALE - 1) * raised
  // Thickens later than it rises, so its back is clear of the flat tiles around it almost at once.
  out.depth = CLOSED_DEPTH + (1 - CLOSED_DEPTH) * raised ** 1.5
  out.lift = (TURN_HEIGHT + 0.5) * raised
  out.alpha = 1 - smooth(SEAL_START + 0.01, FADE_END, t)
  // Seams close shortly before t = 1, so the DOM portrait takes over from a watertight picture.
  out.seal = smooth(SEAL_START, 0.96, t)
  return out
}

/**
 * @param {number} t normalized turn time (0 -> 1)
 * @param {ReturnType<typeof createCubeState>} out
 */
export function restingState(t, out) {
  out.depth = CLOSED_DEPTH + (1 - CLOSED_DEPTH) * smooth(0, DEPTH_END, t)
  out.recede = 1 - (1 - t) ** 3
  // A resting size below the tile size is reached early, a larger one once the cubes are apart.
  out.shrink = smooth(0, DEPTH_END, t)
  out.grow = smooth(0.5, 1, t)
  out.slide = smooth(0, SLIDE_END, t)
  out.settle = smooth(DEPTH_END, SPIN_END, t)
  out.face = 1 - smooth(DEPTH_END, SLIDE_END, t)
  return out
}

/**
 * Share of its distance from the view axis by which perspective displaces a cube at its current depth.
 * Moving the cube back by the same share keeps it in place on screen. 0 for a closed or landed tile.
 *
 * @param {number} lift in pixels, as passed to setCube
 * @param {number} depth thickness as a share of the edge
 * @param {number} scale
 * @param {number} face see turningState
 * @param {number} size tile edge in pixels
 * @param {number} distance of the camera from the wall
 */
export function perspectivePull(lift, depth, scale, face, size, distance) {
  return (lift + size * depth * (face * scale - 1) / 2) / distance
}
