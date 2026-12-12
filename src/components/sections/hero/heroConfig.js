export const HERO_VIDEO_SRC = '/video-project.mp4'
export const HERO_POSTER_SRC = '/hero-poster.webp'
export const HERO_VIDEO_LABEL = 'Portfolio introduction'
export const HERO_PLAYBACK_ERROR = 'The video could not be played. Please try again.'

/**
 * @typedef {Object} HeroControlLabel
 * @property {string} text Visible control text.
 * @property {string} ariaLabel Accessible name including the visible text.
 */

/** @type {Readonly<Record<'play' | 'pause' | 'muted' | 'audioOn', Readonly<HeroControlLabel>>>} */
export const HERO_CONTROL_LABELS = Object.freeze({
  play: Object.freeze({ text: 'PLAY VIDEO', ariaLabel: 'Play video' }),
  pause: Object.freeze({ text: 'PAUSE', ariaLabel: 'Pause video' }),
  muted: Object.freeze({ text: 'MUTED', ariaLabel: 'Muted — unmute video audio' }),
  audioOn: Object.freeze({ text: 'AUDIO ON', ariaLabel: 'Audio on — mute video audio' }),
})
