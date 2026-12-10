// Pure motion model for one cube of the About wall. Everything here is a function of the
// cube's normalized turn time `t` (0 -> 1), so scrubbing in either direction is exactly
// reversible and no tween state ever has to be cached.
//
// Why the cube is pulled forward: a cube spinning in place sweeps a circle of radius ~0.71 S,
// wider than the grid pitch, so any rotation beyond a few degrees would drive its corners
// into the flat neighbours. Solving the intersection numerically (cube cross-section against
// the neighbours' front planes) shows the whole overhanging wedge only clears them once the
// cube is lifted by ~0.97 S. So the motion is: pull the cube out of the wall, spin it in
// front of the wall, push it back in, then let it dissolve at rest on z = 0 and END_YAW.
//
// The cube turns a single quarter turn: its front face (1st face) swings away and the next
// face (2nd face, which carries the portrait) comes round to the front.

/** Total turn in degrees: front face -> next face. */
export const END_YAW = 90

/** Forward pull-out as a multiple of the cube size (the numeric minimum is ~0.972). */
export const LIFT = 1.0
/** t at which the pull-out is complete and the spin begins. */
const SPIN_START = 0.18
/** t at which the spin is complete (yaw = END_YAW). */
const SPIN_END = 0.68
/** t at which the cube is flush with the wall again. */
const SETTLE_END = 0.86
/** t at which the dissolve is complete. */
const FADE_END = 0.99

/**
 * Adjacent cubes in a row must not be lifted or spinning at the same time. A cube may begin its
 * spin once its right-hand neighbour is flush again: (SETTLE_END - SPIN_START) = 0.68 of a turn.
 * 0.76 leaves room for the per-cube jitter below.
 */
export const SEQUENCE_SPACING = 0.76
/** Per-cube start jitter, as a fraction of one turn (kept inside the margin above). */
export const START_JITTER = 0.025

/** @param {number} a @param {number} b @param {number} x */
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * @param {number} t normalized turn time
 * @param {number} seed per-cube value in [0, 1)
 * @param {{ yaw: number, lift: number, alpha: number, settle: number }} out yaw in degrees, lift in cube sizes;
 *   settle is 0 -> 1 as a kept cube eases into its resting pose (see `keep`)
 * @param {boolean} [keep] the cube is not dissolved: it stays solid and, instead of fading, eases
 *   into its recessed, tilted resting pose (the caller applies the pose from `settle`)
 */
export function cubeState(t, seed, out, keep = false) {
  if (t <= 0) {
    out.yaw = 0
    out.lift = 0
    out.alpha = 1
    out.settle = 0
    return out
  }
  if (t >= 1) {
    out.yaw = END_YAW
    out.lift = 0
    out.alpha = keep ? 1 : 0
    out.settle = keep ? 1 : 0
    return out
  }

  // Forward arc. A small press-in anticipation (< 3% of a cube) precedes the pull-out.
  const up = smooth(0, SPIN_START, t)
  const down = smooth(SPIN_END, SETTLE_END, t)
  const press = t < 0.1 ? -0.025 * Math.sin(Math.PI * t / 0.1) * (1 - up) : 0
  out.lift = LIFT * up * (1 - down) + press

  // Spin: asymmetric ease (quick departure, long gentle settle) with a slight wind-up that is
  // scaled per cube. Both are exactly 0 / 1 at the ends, so the cube lands on END_YAW exactly.
  const r = Math.min(1, Math.max(0, (t - SPIN_START) / (SPIN_END - SPIN_START)))
  const eased = Math.pow(r * r * (3 - 2 * r), 0.82 + 0.12 * seed)
  const windup = r < 0.2 ? -(0.016 + 0.014 * seed) * Math.sin(Math.PI * r / 0.2) : 0
  out.yaw = END_YAW * (eased + windup)

  // Dissolve only once the cube is back at rest on the wall plane. A kept cube stays solid and
  // settles into its resting pose over the same stretch.
  out.alpha = keep ? 1 : 1 - smooth(SETTLE_END + 0.02, FADE_END, t)
  out.settle = keep ? smooth(SETTLE_END + 0.02, 1, t) : 0
  return out
}
