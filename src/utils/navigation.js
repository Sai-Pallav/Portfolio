/** @type {import('lenis').default | null} */
let activeLenis = null
const listeners = new Set()

/** Publish the instance owned by SmoothScroll. */
export function registerLenis(instance) {
  if (activeLenis === instance) return
  activeLenis = instance
  listeners.forEach(listener => listener())
}

/** A late cleanup must leave a replacement instance alone. */
export function unregisterLenis(instance) {
  if (activeLenis === instance) registerLenis(null)
}

export function getLenisInstance() {
  return activeLenis
}

/** @param {() => void} listener Called when the active instance changes. */
export function subscribeLenis(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const navTargetListeners = new Set()

/** Announce where a navigation link is heading, before any scrolling starts. @param {string | null} id */
export function announceNavTarget(id) {
  navTargetListeners.forEach(listener => listener(id))
}

/** @param {(id: string | null) => void} listener Called with the target section ID. */
export function subscribeNavTarget(listener) {
  navTargetListeners.add(listener)
  return () => navTargetListeners.delete(listener)
}

/** @param {string} search */
export function isContactPreviewMode(search) {
  return new URLSearchParams(search).has('contact_preview')
}

/**
 * @param {string} hash
 * @returns {string | null} Decoded ID, or null for an empty or malformed fragment.
 */
export function parseHashTargetId(hash) {
  if (typeof hash !== 'string') return null
  try {
    return decodeURIComponent(hash.replace(/^#/, '')) || null
  } catch {
    return null
  }
}

/** @param {string} hash */
export function isProjectDeepLinkHash(hash) {
  return parseHashTargetId(hash)?.startsWith('project-') ?? false
}

/** @param {string | null} id */
export function resolveElementById(id) {
  return id ? document.getElementById(id) : null
}

/** @param {MouseEvent | import('react').MouseEvent} event */
export function isModifiedClick(event) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
    (typeof event.button === 'number' && event.button !== 0)
}
