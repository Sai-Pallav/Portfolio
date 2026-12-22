/** Vertical field of view over the section height, in degrees. */
const FOV = 18

/**
 * Camera distance from the wall plane (z = 0), in world units = CSS pixels. Shared by the
 * renderer and the resting layout so both use the same projection.
 *
 * @param {number} height wall height in CSS pixels
 */
export function cameraDistance(height) {
  return height / 2 / Math.tan((FOV * Math.PI) / 360)
}
