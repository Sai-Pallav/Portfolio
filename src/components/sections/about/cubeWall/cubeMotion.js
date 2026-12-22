// Pure motion model for one cube of the About wall. Every output is a deterministic function
// of normalized turn time `t` (0 -> 1), so scrubbing forward or backward is strictly reversible.
//
// A closed tile is a CLOSED_DEPTH thick slab whose front face lies on the wall plane (z = 0), so no
// side face can show. From there the two kinds of cube use separate depth lanes, which is what
// makes collisions impossible rather than hidden:
//   1. Turning tiles rise until even their bounding sphere is in front of the wall, turn 180 deg
//      there, and land flush again. Portrait tiles then seal their seams, the others dissolve.
//   2. Resting cubes move straight back behind the wall (`recede`, ease-out) and only then tilt and
//      slide (`settle`, ease-in-out).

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
/** Turn time at which a tile has grown to full depth. Rotation and sliding start here. */
const DEPTH_END = 0.18
const SPIN_END = 0.74
const LAND_END = 0.88
const FADE_END = 0.99

/** Tiles one step apart start this share of a turn apart, so one has landed before the next turns. */
export const SEQUENCE_SPACING = 0.78
/** Per-cube start jitter kept well inside the spacing margin. */
export const START_JITTER = 0.02

/** Resting cubes trail the wave front by this share of a turn, so the wall opens before they move. */
export const REST_DELAY = 0.3

/** @param {number} a @param {number} b @param {number} x */
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function createCubeState() {
  return { yaw: 0, pitch: 0, lift: 0, scale: 1, depth: CLOSED_DEPTH, alpha: 1, seal: 0, recede: 0, shrink: 0, settle: 0, grow: 0 }
}

/**
 * @param {number} t normalized turn time (0 -> 1)
 * @param {ReturnType<typeof createCubeState>} out `lift` raises the tile, in edges; `scale` keeps its centre
 */
export function turningState(t, out) {
  const raised = smooth(0, DEPTH_END, t) * (1 - smooth(SPIN_END, LAND_END, t))
  const turn = smooth(DEPTH_END, SPIN_END, t)
  out.yaw = END_YAW * turn
  out.pitch = PITCH_PEAK * Math.sin(Math.PI * turn)
  out.scale = 1 + (TURN_SCALE - 1) * raised
  out.depth = CLOSED_DEPTH + (1 - CLOSED_DEPTH) * raised
  out.lift = (TURN_HEIGHT + 0.5) * raised
  out.alpha = 1 - smooth(LAND_END + 0.01, FADE_END, t)
  // Seams close shortly before t = 1, so the DOM portrait takes over from a watertight picture.
  out.seal = smooth(LAND_END, 0.96, t)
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
  out.settle = smooth(DEPTH_END, 1, t)
  return out
}
