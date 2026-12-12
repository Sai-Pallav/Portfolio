import { memo } from 'react'
import { personal } from '@/data/personal'
import { HERO_POSTER_SRC, HERO_VIDEO_LABEL, HERO_VIDEO_SRC } from './hero/heroConfig'
import HeroMediaControls from './hero/HeroMediaControls'
import { useHeroPlayback } from './hero/hooks/useHeroPlayback'
import './hero/hero.css'

function Hero() {
  const {
    videoRef, preloadMode, prewarmPlayback, isPlaying, isMuted, playbackError,
    togglePlay, toggleMute, mediaEventHandlers,
  } = useHeroPlayback()

  return (
    <section
      id="hero"
      aria-label="Hero"
      className="relative h-screen w-full overflow-hidden bg-bg"
    >
      <h1 className="sr-only">{personal.name} — {personal.role}</h1>
      <video
        ref={videoRef}
        poster={HERO_POSTER_SRC}
        preload={preloadMode}
        src={HERO_VIDEO_SRC}
        loop
        muted={isMuted}
        playsInline
        aria-label={HERO_VIDEO_LABEL}
        className="w-full h-full object-cover hero-video select-none pointer-events-none"
        {...mediaEventHandlers}
      />
      <HeroMediaControls
        isPlaying={isPlaying}
        isMuted={isMuted}
        playbackError={playbackError}
        onPlayIntent={prewarmPlayback}
        onTogglePlay={togglePlay}
        onToggleMute={toggleMute}
      />
    </section>
  )
}

export default memo(Hero)
