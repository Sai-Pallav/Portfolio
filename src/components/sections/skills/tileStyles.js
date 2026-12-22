import { createContext } from 'react'

/**
 * Selectable tile edge styles. Depths are SVG units below the top face.
 * `plates` floats the tile above a fixed base; `block` is one solid body.
 * Each light is a stroke around the front edge. Tones: `glow` (soft accent),
 * `line` (fine bright line) and `groove` (dark channel a line sits in).
 */
export const TILE_STYLES = [
  {
    id: 'n1',
    label: 'Plates',
    body: 'plates',
    lights: [
      { tone: 'glow', depth: -2, width: 8, opacity: 0.26 },
      { tone: 'glow', depth: -0.4, width: 3.8, opacity: 0.42 },
      { tone: 'line', depth: 1.3, width: 1.1, opacity: 0.95 },
    ],
  },
  {
    id: 'l4',
    label: 'Base glow',
    body: 'block',
    lights: [
      { tone: 'glow', depth: 15.6, width: 9, opacity: 0.12 },
      { tone: 'glow', depth: 15.6, width: 5.4, opacity: 0.2 },
      { tone: 'glow', depth: 15.6, width: 2.8, opacity: 0.45 },
      { tone: 'line', depth: 15.6, width: 1.2, opacity: 1 },
    ],
  },
  {
    id: 'l1',
    label: 'Hairline',
    body: 'block',
    lights: [
      { tone: 'groove', depth: 8, width: 2.8, opacity: 0.9 },
      { tone: 'glow', depth: 8, width: 4, opacity: 0.3 },
      { tone: 'line', depth: 8, width: 1.1, opacity: 1 },
    ],
  },
]

const DEFAULT_TILE_STYLE_ID = 'l4'
const STORAGE_KEY = 'skills-tile-style'

export function getTileStyle(id) {
  return (
    TILE_STYLES.find((style) => style.id === id) ??
    TILE_STYLES.find((style) => style.id === DEFAULT_TILE_STYLE_ID)
  )
}

export function readStoredTileStyleId() {
  try {
    return getTileStyle(window.localStorage.getItem(STORAGE_KEY)).id
  } catch {
    return DEFAULT_TILE_STYLE_ID
  }
}

export function storeTileStyleId(id) {
  try {
    window.localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit.
  }
}

export const TileStyleContext = createContext(getTileStyle(DEFAULT_TILE_STYLE_ID))
