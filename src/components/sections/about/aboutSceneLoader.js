/**
 * One request per chunk, shared by every mount and by StrictMode effect replay.
 *
 * @template {import('react').ComponentType<any>} C
 * @param {() => Promise<{ default: C }>} importer
 */
function createLoader(importer) {
  let loaded = /** @type {C | null} */ (null)
  let pending = /** @type {Promise<C> | null} */ (null)
  return {
    cached: () => loaded,
    load() {
      pending ??= importer().then(
        (module) => {
          loaded = module.default
          return loaded
        },
        (error) => {
          pending = null
          throw error
        },
      )
      return pending
    },
  }
}

/** The WebGL wall. The only path from the page to three.js in this section. */
export const wallLoader = createLoader(() => import('./AboutTileWall'))
/** The tuning panel. It needs no WebGL, so it also loads where the wall does not. */
export const controllerLoader = createLoader(() => import('./AboutController'))
