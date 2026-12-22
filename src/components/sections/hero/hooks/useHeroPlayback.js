import { useCallback, useEffect, useRef, useState } from 'react'
import { HERO_PLAYBACK_ERROR } from '../heroConfig'

const INITIALLY_MUTED = true

function isSilent(video) {
  return video.muted || video.volume === 0
}

/**
 * @typedef {Object} HeroPlayback
 * @property {import('react').RefObject<HTMLVideoElement | null>} videoRef The controlled media element.
 * @property {'none' | 'metadata'} preloadMode Keep video requests deferred until playback intent.
 * @property {() => void} prewarmPlayback Request metadata on the first Play hover, focus, or activation.
 * @property {boolean} isPlaying Whether playback has started and has not paused or ended.
 * @property {boolean} isMuted Whether the element is muted or its volume is zero.
 * @property {string | null} playbackError Message for the controls' polite live region.
 * @property {() => Promise<void>} togglePlay Start playback or cancel a pending or active play.
 * @property {() => void} toggleMute Toggle the element's audio, restoring volume if necessary.
 * @property {import('react').VideoHTMLAttributes<HTMLVideoElement>} mediaEventHandlers
 *   Spread onto the video to follow playback and volume changes from any source.
 */

/** @returns {HeroPlayback} */
export function useHeroPlayback() {
  const videoRef = useRef(null)
  const isMountedRef = useRef(false)
  const playRequestIdRef = useRef(0)
  const isPlayPendingRef = useRef(false)
  const pauseRequestedRef = useRef(false)
  const [preloadMode, setPreloadMode] = useState('none')
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(INITIALLY_MUTED)
  const [playbackError, setPlaybackError] = useState(null)

  const prewarmPlayback = useCallback(() => {
    setPreloadMode(prev => prev === 'none' ? 'metadata' : prev)
  }, [])

  const invalidatePlay = useCallback(() => {
    playRequestIdRef.current += 1
    isPlayPendingRef.current = false
    pauseRequestedRef.current = true
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    if (videoRef.current) videoRef.current.muted = INITIALLY_MUTED

    return () => {
      isMountedRef.current = false
      invalidatePlay()
    }
  }, [invalidatePlay])

  const togglePlay = useCallback(async () => {
    const video = videoRef.current
    if (!video) return

    if (isPlayPendingRef.current || (!video.paused && !video.ended)) {
      invalidatePlay()
      video.pause()
      setIsPlaying(false)
      return
    }

    prewarmPlayback()
    setPlaybackError(null)
    const requestId = ++playRequestIdRef.current
    isPlayPendingRef.current = true
    pauseRequestedRef.current = false
    try {
      const result = video.play()
      if (result) await result
    } catch (error) {
      if (!isMountedRef.current || playRequestIdRef.current !== requestId) return
      // A rejected retry must also keep any older, delayed play from taking over.
      invalidatePlay()
      setIsPlaying(false)
      if (error?.name !== 'AbortError') setPlaybackError(HERO_PLAYBACK_ERROR)
      return
    }

    if (!isMountedRef.current || playRequestIdRef.current !== requestId) {
      // A newer Play may already own this same element after Play → Pause → Play.
      if (!isMountedRef.current || pauseRequestedRef.current) video.pause()
      return
    }
    isPlayPendingRef.current = false
    setIsPlaying(!video.paused && !video.ended)
  }, [invalidatePlay, prewarmPlayback])

  const toggleMute = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    const nextMuted = !isSilent(video)
    if (!nextMuted && video.volume === 0) video.volume = 1
    video.muted = nextMuted
  }, [])

  function onPlaybackStarted({ currentTarget: video }) {
    if (video.paused || video.ended) return
    setIsPlaying(true)
    setPlaybackError(null)
  }

  function onPlaybackStopped({ currentTarget: video }) {
    // A queued pause event can arrive after the next play has already started.
    if (!video.paused && !video.ended) return
    invalidatePlay()
    setIsPlaying(false)
  }

  const mediaEventHandlers = {
    onPlay: onPlaybackStarted,
    onPlaying: onPlaybackStarted,
    onPause: onPlaybackStopped,
    onEnded: onPlaybackStopped,
    onVolumeChange: event => setIsMuted(isSilent(event.currentTarget)),
    onError() {
      invalidatePlay()
      setIsPlaying(false)
      setPlaybackError(HERO_PLAYBACK_ERROR)
    },
  }

  return {
    videoRef, preloadMode, prewarmPlayback, isPlaying, isMuted, playbackError,
    togglePlay, toggleMute, mediaEventHandlers,
  }
}
