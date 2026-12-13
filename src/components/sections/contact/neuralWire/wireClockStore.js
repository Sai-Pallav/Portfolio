import {
  bindAnimationClock,
  NEURAL_PHASE_WINDOW_SECONDS,
  NEURAL_TIME_SCALE,
  WIRE_CLOCK_EVENTS,
} from './animationContract.js'

const INITIAL = Object.freeze({
  wavesPaused: false,
  neuralPaused: false,
  waveTime: 0,
  neuralTime: 0,
  wanderTime: 0,
  ambientTime: 0,
})

/**
 * One clock pair per config provider. subscribe observes all snapshots, while
 * subscribeControls observes only pause, seek and reset for the UI and demand frames.
 * Times are seconds. Only ambient time wraps on the CPU, as in the original scene.
 */
export function createWireClockStore() {
  let snapshot = INITIAL
  let controls = INITIAL
  const listeners = new Set()
  const controlListeners = new Set()

  function subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  function subscribeControls(listener) {
    controlListeners.add(listener)
    return () => controlListeners.delete(listener)
  }

  function publish(next, isControl) {
    snapshot = next
    if (isControl) controls = next
    for (const listener of listeners) listener()
    if (isControl) {
      for (const listener of controlListeners) listener()
    }
    return next
  }

  function setWavesPaused(value) {
    const wavesPaused = Boolean(value)
    if (snapshot.wavesPaused !== wavesPaused) publish({ ...snapshot, wavesPaused }, true)
  }

  function setNeuralPaused(value) {
    const neuralPaused = Boolean(value)
    if (snapshot.neuralPaused !== neuralPaused) publish({ ...snapshot, neuralPaused }, true)
  }

  function seekWaveTime(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    if (snapshot.waveTime !== value) publish({ ...snapshot, waveTime: value }, true)
  }

  function seekNeuralTime(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    if (snapshot.neuralTime !== value) publish({ ...snapshot, neuralTime: value }, true)
  }

  /** Advance only the running channels, preserving phase across speed changes. */
  function advance(delta, { waveSpeed = 1, neuralSpeed = 1, nodeWanderSpeed = 1.5 } = {}) {
    if (!Number.isFinite(delta) || delta <= 0) return snapshot
    const dt = Math.min(delta, 0.05)
    const wave = !snapshot.wavesPaused && waveSpeed > 0
    const signal = !snapshot.neuralPaused && neuralSpeed > 0
    const wander = !snapshot.neuralPaused && nodeWanderSpeed > 0
    if (!wave && !signal && !wander) return snapshot

    const next = { ...snapshot }
    if (wave) next.waveTime += dt * waveSpeed
    if (signal) next.neuralTime += dt * neuralSpeed * NEURAL_TIME_SCALE
    if (wander) next.wanderTime += dt * nodeWanderSpeed * NEURAL_TIME_SCALE
    if (signal || wander) next.ambientTime = (next.ambientTime + dt) % NEURAL_PHASE_WINDOW_SECONDS
    return publish(next, false)
  }

  /** Reduced motion returns to rest without changing the user's pause selections. */
  function reset({ preservePause = false } = {}) {
    const { wavesPaused, neuralPaused } = snapshot
    publish(preservePause ? { ...INITIAL, wavesPaused, neuralPaused } : INITIAL, true)
  }

  return {
    subscribe,
    subscribeControls,
    getSnapshot: () => snapshot,
    getControlSnapshot: () => controls,
    setWavesPaused,
    setNeuralPaused,
    seekWaveTime,
    seekNeuralTime,
    advance,
    reset,
  }
}

/**
 * Bridge legacy window probes once per committed provider. Store actions do
 * not redispatch events, so an incoming event cannot echo back to the window.
 */
export function connectWireClock(clock) {
  const unbind = bindAnimationClock(clock)
  const handlers = [
    [WIRE_CLOCK_EVENTS.wavePause, event => clock.setWavesPaused(event.detail?.paused)],
    [WIRE_CLOCK_EVENTS.waveSeek, event => clock.seekWaveTime(event.detail?.time)],
    [WIRE_CLOCK_EVENTS.neuralPause, event => clock.setNeuralPaused(event.detail?.paused)],
    [WIRE_CLOCK_EVENTS.neuralSeek, event => clock.seekNeuralTime(event.detail?.time)],
  ]
  for (const [name, listener] of handlers) window.addEventListener(name, listener)
  return () => {
    for (const [name, listener] of handlers) window.removeEventListener(name, listener)
    unbind()
    clock.reset()
  }
}
