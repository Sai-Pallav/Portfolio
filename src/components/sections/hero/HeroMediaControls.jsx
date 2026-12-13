import { memo } from 'react'
import { HERO_CONTROL_LABELS } from './heroConfig'
import { AudioOnIcon, MutedIcon, PauseIcon, PlayIcon } from './HeroMediaIcons'

const BUTTON_CLASS = [
  'group flex items-center gap-2 py-2.5 rounded-full bg-black/40 hover:bg-black/70',
  'border border-white/15 hover:border-white/30 backdrop-blur-md text-white/80 hover:text-white',
  'transition-all duration-300 shadow-lg cursor-pointer',
  'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
  'focus-visible:ring-offset-2 focus-visible:ring-offset-black/70',
].join(' ')
const LABEL_CLASS = 'font-mono text-xs tracking-wider uppercase font-medium'

function HeroMediaControls({ isPlaying, isMuted, playbackError, onPlayIntent, onTogglePlay, onToggleMute }) {
  const playback = isPlaying ? HERO_CONTROL_LABELS.pause : HERO_CONTROL_LABELS.play
  const audio = isMuted ? HERO_CONTROL_LABELS.muted : HERO_CONTROL_LABELS.audioOn

  return (
    <>
      <span className="sr-only" role="status" aria-live="polite">{playbackError}</span>
      <div className="absolute bottom-[37px] right-[92px] sm:right-24 z-30 flex items-center gap-3 pointer-events-auto">
        <button
          type="button"
          onPointerEnter={onPlayIntent}
          onFocus={onPlayIntent}
          onClick={onTogglePlay}
          className={`${BUTTON_CLASS} px-4`}
          aria-label={playback.ariaLabel}
        >
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
          <span className={LABEL_CLASS}>{playback.text}</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          className={`${BUTTON_CLASS} px-3.5`}
          aria-label={audio.ariaLabel}
        >
          {isMuted ? <MutedIcon /> : <AudioOnIcon />}
          <span className={LABEL_CLASS}>{audio.text}</span>
        </button>
      </div>
    </>
  )
}

export default memo(HeroMediaControls)
