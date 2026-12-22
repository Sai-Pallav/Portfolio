/** @typedef {typeof import('./ContactSceneLayer.jsx').default} SceneLayer */

/** @type {SceneLayer | null} */
let loaded = null
/** @type {Promise<SceneLayer> | null} */
let pending = null

/** Reuse a previously mounted layer without flashing the pending controls. */
export function getCachedContactSceneLayer() {
  return loaded
}

/** Share a single request across mounts, including StrictMode effect replay. */
export function loadContactSceneLayer() {
  if (!pending) {
    pending = import('./ContactSceneLayer.jsx')
      .then(module => {
        loaded = module.default
        return loaded
      })
      .catch(error => {
        pending = null
        throw error
      })
  }
  return pending
}
