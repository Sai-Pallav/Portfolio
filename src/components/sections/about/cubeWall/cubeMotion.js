// Pure motion model for one cube of the About wall. Everything here is a function of the
// cube's normalized turn time `t` (0 -> 1), so scrubbing in either direction is exactly
// reversible and no tween state ever has to be cached.
//
// Two distinct, monotonic trajectories:
//   1. Normal / portrait cubes (`isRestingCube = false`):
//      Phase 1 — Lift Out (+Z): smoothly lifts forward by 25% of cubeSize from z = 0.
//      Phase 2 — Single Diagonal 3-Face Flip: one monotonic 0 -> -180 deg turn in Euler 'ZXY'
//        order with synchronized arch pitch (0 -> +28 deg -> 0) and minimal roll (0 -> +6 deg -> 0).
//      Phase 3 — Retract Inwards (-Z): settles strictly to (0, -180 deg, 0) at z = 0.
//   2. Resting diagonal cubes (`isRestingCube = true`):
//      One continuous monotonic ease directly from the closed wall (0, 0, 0) at z = 0 straight
//      into their final anchored resting pose — zero inward dip, zero bounce, zero re-emergence.

/** Total turn in degrees for flipping cubes: Face 1 (front) -> Face 2 (back, -Math.PI rad). */
export const END_YAW = -180

/**
 * Restrained peak forward +Z lift as a multiple of cubeSize (25%, within 18%-28% so cubes stay
 * crisp without perspective bloating).
 */
export const LIFT = 0.25

/** Peak forward pitch (rotation.x, degrees) tilting the charcoal top face toward the camera. */
export const PITCH_PEAK = 28
/** Minimal diagonal cant/roll (rotation.z, degrees) aligned with the diagonal wave. */
export const ROLL_PEAK = 6

/** t at which the initial +Z lift-out ramps into the single 180 deg turn. */
const SPIN_START = 0.14
/** t at which the 180 deg turn completes (yaw = END_YAW). */
const SPIN_END = 0.74
/** t at which a flipping cube has retracted flush with z = 0 again. */
export const SETTLE_END = 0.88
/** t at which non-portrait background cubes finish dissolving. */
const FADE_END = 0.99

/**
 * Adjacent cubes along both grid axes wait by SEQUENCE_SPACING of a turn so no two neighboring
 * active cubes ever intersect in 3D space.
 */
export const SEQUENCE_SPACING = 0.78
/** Per-cube start jitter, as a fraction of one turn (kept inside the spacing margin). */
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
 *   yaw/pitch/roll in degrees, lift in cube sizes, alpha in [0, 1], settle in [0, 1] for resting cubes,
 *   seal in [0, 1] closing inter-tile gaps over [SETTLE_END, 1] for portrait cubes
 * @param {boolean} [isRestingCube] true for diagonal ribbon cubes that ease directly into their resting pose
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
    // Direct one-phase quintic ease from closed wall (0, 0, 0) @ z = 0 into final resting pose.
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

  // Smooth restrained +Z lift-out and flush -Z retraction back to z = 0.
  out.lift = LIFT * smooth(0, 0.22, t) * (1 - smooth(0.66, SETTLE_END, t))

  // Strictly one smooth, monotonic 0 -> -180 deg turn with synchronized single-arch pitch & roll.
  const r = Math.min(1, Math.max(0, (t - SPIN_START) / (SPIN_END - SPIN_START)))
  const s = r * r * (3 - 2 * r)
  const arch = Math.sin(Math.PI * s)
  out.yaw = END_YAW * s
  out.pitch = PITCH_PEAK * arch
  out.roll = ROLL_PEAK * arch

  // Background cubes dissolve once back at z = 0; portrait cubes close their XY gap over 0.88 -> 1.0.
  out.alpha = 1 - smooth(SETTLE_END + 0.02, FADE_END, t)
  out.settle = 0
  out.seal = smooth(SETTLE_END, 1, t)
  return out
}
