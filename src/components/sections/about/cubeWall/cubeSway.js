// Motion of the resting cubes under the cursor. Each cube behaves like a ball on a spring: a stroke
// across it drags its surface along, so it turns the way the cursor moves and further the faster it
// moves, up to about 25 degrees for one quick flick.
// World axes: x right, y up, z towards the viewer.

/** Spring frequency in rad/s, and damping relative to critical: hardly any swing back, still after ~1 s. */
const FREQUENCY = 7.5
const DAMPING = 0.8
/** Turning speed a stroke approaches, in rad/s, and the stroke speed that scales it, in edges/s. */
const MAX_SPIN = 8
const SPIN_SPEED = 14
/** Stroke length over a cube, in edges, after which it has mostly taken up the cursor's speed. */
const GRIP_LENGTH = 0.7
/** Distance from the cube's centre, in edges, where the grip starts to fade and where it ends. */
const GRIP_NEAR = 0.5
const GRIP_FAR = 1.15
/** Turn in the screen plane when a cube is caught off centre, relative to the main turn. */
const TWIST = 0.7
/** Sideways push: share of the cursor's speed passed on, and the furthest shift in edges. */
const PUSH = 0.02
export const MAX_SHIFT = 0.1
/** Longest integration step in seconds, and the longest gap between frames that is caught up. */
const MAX_STEP = 1 / 120
const MAX_FRAME = 1 / 20
/** Below these a cube is at rest: radians, rad/s, and edges for the shift. */
const STILL_ANGLE = 0.002
const STILL_SPIN = 0.02
const STILL_SHIFT = 0.0008

/** Values per cube: turn quaternion xyzw, spin xyz, shift xy, shift speed xy (shifts in edges). */
export const SWAY_STRIDE = 11

export class CubeSway {
  /** @param {number} count */
  constructor(count) {
    this.count = count
    this.data = new Float32Array(count * SWAY_STRIDE)
    this.active = new Uint8Array(count)
    this.reset()
  }

  reset() {
    this.data.fill(0)
    for (let o = 3; o < this.data.length; o += SWAY_STRIDE) this.data[o] = 1
    this.active.fill(0)
  }

  /**
   * One piece of a stroke, all lengths in cube edges and y pointing up.
   *
   * @param {number} index
   * @param {number} px @param {number} py cursor relative to the cube's centre
   * @param {number} dx @param {number} dy movement
   * @param {number} seconds time the movement took
   * @returns {boolean} whether the cube was touched
   */
  stroke(index, px, py, dx, dy, seconds) {
    const distance = Math.hypot(px, py)
    if (distance >= GRIP_FAR) return false
    const length = Math.hypot(dx, dy)
    if (!(length > 0)) return false
    const fade = Math.min(1, Math.max(0, (GRIP_FAR - distance) / (GRIP_FAR - GRIP_NEAR)))
    // By distance travelled rather than per event, so the result does not depend on the mouse's rate.
    const grip = fade * fade * (3 - 2 * fade) * (1 - Math.exp(-length / GRIP_LENGTH))
    const speed = length / seconds
    const spin = MAX_SPIN * (1 - Math.exp(-speed / SPIN_SPEED))
    const ux = dx / length
    const uy = dy / length

    const { data } = this
    const o = index * SWAY_STRIDE
    data[o + 4] += (-uy * spin - data[o + 4]) * grip
    data[o + 5] += (ux * spin - data[o + 5]) * grip
    data[o + 6] += ((px * uy - py * ux) * spin * TWIST - data[o + 6]) * grip
    data[o + 9] += (ux * speed * PUSH - data[o + 9]) * grip
    data[o + 10] += (uy * speed * PUSH - data[o + 10]) * grip
    this.active[index] = 1
    return true
  }

  /**
   * Advance one touched cube.
   * @param {number} index @param {number} seconds @param {number} maxShift in edges
   */
  step(index, seconds, maxShift) {
    const { data } = this
    const o = index * SWAY_STRIDE
    const elapsed = Math.min(seconds, MAX_FRAME)
    const steps = Math.max(1, Math.ceil(elapsed / MAX_STEP))
    const dt = elapsed / steps
    const pull = FREQUENCY * FREQUENCY * dt
    const drag = Math.exp(-2 * DAMPING * FREQUENCY * dt)

    for (let i = 0; i < steps; i += 1) {
      const x = data[o]
      const y = data[o + 1]
      const z = data[o + 2]
      const w = data[o + 3]
      // Towards rest by the shorter way round, should repeated strokes add up to more than half a turn.
      const home = w < 0 ? -2 : 2
      const sx = (data[o + 4] - pull * home * x) * drag
      const sy = (data[o + 5] - pull * home * y) * drag
      const sz = (data[o + 6] - pull * home * z) * drag
      data[o + 4] = sx
      data[o + 5] = sy
      data[o + 6] = sz

      const rate = Math.hypot(sx, sy, sz)
      if (rate > 0) {
        const half = rate * dt / 2
        const s = Math.sin(half) / rate
        const c = Math.cos(half)
        const ax = sx * s
        const ay = sy * s
        const az = sz * s
        const nx = c * x + ax * w + ay * z - az * y
        const ny = c * y + ay * w + az * x - ax * z
        const nz = c * z + az * w + ax * y - ay * x
        const nw = c * w - ax * x - ay * y - az * z
        const norm = 1 / Math.hypot(nx, ny, nz, nw)
        data[o] = nx * norm
        data[o + 1] = ny * norm
        data[o + 2] = nz * norm
        data[o + 3] = nw * norm
      }

      data[o + 9] = (data[o + 9] - pull * data[o + 7]) * drag
      data[o + 10] = (data[o + 10] - pull * data[o + 8]) * drag
      data[o + 7] += data[o + 9] * dt
      data[o + 8] += data[o + 10] * dt
      const shift = Math.hypot(data[o + 7], data[o + 8])
      if (shift > maxShift) {
        const back = maxShift / shift
        data[o + 7] *= back
        data[o + 8] *= back
        data[o + 9] *= back
        data[o + 10] *= back
      }
    }

    const angle = 2 * Math.hypot(data[o], data[o + 1], data[o + 2])
    const spin = Math.hypot(data[o + 4], data[o + 5], data[o + 6])
    const shift = Math.hypot(data[o + 7], data[o + 8])
    const shiftSpeed = Math.hypot(data[o + 9], data[o + 10])
    if (angle < STILL_ANGLE && spin < STILL_SPIN && shift < STILL_SHIFT && shiftSpeed < STILL_SHIFT * FREQUENCY) {
      data.fill(0, o, o + SWAY_STRIDE)
      data[o + 3] = 1
      this.active[index] = 0
    }
  }
}
