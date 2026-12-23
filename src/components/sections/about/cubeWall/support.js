/**
 * Screens that get the settled scene without the cube wall: phones, in either orientation. Starting
 * WebGL there blocks scrolling for a third of a second or more.
 */
export const STATIC_SCENE_MEDIA = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)'

/** Devices too slow, or connections too costly, for the wall. @returns {boolean} */
export function isLowPower() {
  const { hardwareConcurrency, deviceMemory, connection } = /** @type {any} */ (navigator)
  return hardwareConcurrency <= 2 || deviceMemory <= 2 || Boolean(connection?.saveData)
}

/**
 * Whether the browser has WebGL2, which three.js requires. This never opens a context: a device that
 * refuses one is found when the wall creates its renderer, and falls back the same way.
 * @returns {boolean}
 */
export function hasWebGL2() {
  return typeof window.WebGL2RenderingContext !== 'undefined'
}
