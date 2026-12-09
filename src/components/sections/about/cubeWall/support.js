/** @type {boolean | null} */
let cached = null

/**
 * Cheap WebGL feature test, run once before the cube wall is mounted. It lives apart from the
 * renderer so the page can ask without loading three.js.
 * @returns {boolean}
 */
export function supportsWebGL() {
  if (cached !== null) return cached
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    cached = Boolean(gl)
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    cached = false
  }
  return cached
}
