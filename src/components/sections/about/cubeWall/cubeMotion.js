// Pure motion model for one cube of the About wall. Every output is a deterministic function
// of normalized turn time `t` (0 -> 1), so scrubbing forward or backward is strictly reversible.
//
// Two monotonic trajectories:
//   1. Normal / portrait cubes (`isRestingCube = false`):
//      - Smooth +Z lift-out capped at 24% of cubeSize (clears neighbors without perspective bloat)
//      - Single monotonic 0 -> -180 deg Y-turn in Euler 'ZXY' order with restrained forward
//        X-pitch (0 -> +28 deg -> 0) and zero Z-roll wobble
//      - Retracts flush back to z = 0; non-portrait cubes dissolve, portrait cubes seal seams
//   2. Resting diagonal cubes (`isRestingCube = true`):
//      - Single continuous quintic curve directly from closed wall (0, 0, 0) @ z = 0 into their
//        anchored 3-face resting pose with zero inward dip or pop-back-out bounce.

/** Total turn in degrees for flipping cubes: Face 1 (front) -> Face 2 (back, -Math.PI rad). */
export const END_YAW = -180

/** Restrained peak forward +Z lift as a multiple of cubeSize (within 18%–28%). */
export const LIFT = 0.24

/** Peak forward pitch (rotation.x, degrees) tilting the dark charcoal top face toward camera. */
export const PITCH_PEAK = 28

/** Zero Z-roll wobble for a crisp, disciplined architectural flip. */
export const ROLL_PEAK = 0

const SPIN_START = 0.12
const SPIN_END = 0.74
export const SETTLE_END = 0.88
const FADE_END = 0.99

/**
 * Adjacent cubes along both grid axes wait by SEQUENCE_SPACING of a turn so lifted/rotating
 * cubes clear neighbors cleanly without interpenetration.
 */
export const SEQUENCE_SPACING = 0.78
/** Per-cube start jitter kept well inside the spacing margin. */
export const START_JITTER = 0.02

/** @param {number} a @param {number} b @param {number} x */
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * @param {number} t normalized turn time (0 -> 1)
 * @param {number} _seed per-cube value in [0, 1)
 * @param {{ yaw: number, pitch: number, roll: number, lift: number, alpha: number, settle: number, seal: number }} out
 * @param {boolean} [isRestingCube]
 */
export function cubeState(t, _seed, out, isRestingCube = false) {
  if (t <= 0) {
    out.yaw = 0
    out.pitch = 0
    out.roll = 0
    out.lift = 0
    out.alpha = 1
    out.settle = 0
    out.seal = 0
    return out
  }
  if (t >= 1) {
    out.yaw = isRestingCube ? 0 : END_YAW
    out.pitch = 0
    out.roll = 0
    out.lift = 0
    out.alpha = isRestingCube ? 1 : 0
    out.settle = isRestingCube ? 1 : 0
    out.seal = isRestingCube ? 0 : 1
    return out
  }

  if (isRestingCube) {
    // Single continuous quintic ease from (0, 0, 0) @ z = 0 directly into resting pose.
    const e = t * t * t * (t * (t * 6 - 15) + 10)
    out.yaw = 0
    out.pitch = 0
    out.roll = 0
    out.lift = 0
    out.alpha = 1
    out.settle = e
    out.seal = 0
    return out
  }

  out.lift = LIFT * smooth(0, 0.22, t) * (1 - smooth(0.66, SETTLE_END, t))

  const r = Math.min(1, Math.max(0, (t - SPIN_START) / (SPIN_END - SPIN_START)))
  const s = r * r * (3 - 2 * r)
  const arch = Math.sin(Math.PI * s)
  out.yaw = END_YAW * s
  out.pitch = PITCH_PEAK * arch
  out.roll = ROLL_PEAK * arch

  out.alpha = 1 - smooth(SETTLE_END + 0.01, FADE_END, t)
  out.settle = 0
  // Finish sealing inter-tile gaps slightly before t = 1 so every portrait cube is 100%
  // watertight before the DOM portrait hands off underneath.
  out.seal = smooth(SETTLE_END, 0.96, t)
  return out
}
