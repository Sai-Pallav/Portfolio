import { useEffect, useRef, useState } from 'react'
import portraitPng from '@/assets/about-portrait.png'
import portraitWebp from '@/assets/about-portrait.webp'
import { personal } from '@/data/personal'

const portraitSources = [portraitWebp, portraitPng]

/** @typedef {{src: string, width: number, height: number} | {src: null}} PortraitAsset */

/**
 * @param {{
 *   portraitRef: import('react').RefObject<HTMLElement | null>,
 *   onReady: (portrait: PortraitAsset) => void,
 *   imageConfig?: { scale: number, x: number, y: number, feather: number }
 * }} props
 */
export default function PhotoCard({ portraitRef, onReady, imageConfig }) {
  const imageRef = useRef(/** @type {HTMLImageElement | null} */ (null))
  const [sourceIndex, setSourceIndex] = useState(0)
  const src = portraitSources[sourceIndex]

  useEffect(() => {
    const image = imageRef.current
    if (!image) return

    let current = true
    image.decode().then(
      () => {
        if (current) onReady({ src, width: image.naturalWidth, height: image.naturalHeight })
      },
      () => {
        if (!current) return
        if (sourceIndex === portraitSources.length - 1) onReady({ src: null })
        setSourceIndex(sourceIndex + 1)
      },
    )
    return () => { current = false }
  }, [onReady, sourceIndex, src])

  const style = imageConfig
    ? /** @type {import('react').CSSProperties} */ ({
      '--portrait-scale': String(imageConfig.scale ?? 1),
      '--portrait-x': `${imageConfig.x ?? 0}px`,
      '--portrait-y': `${imageConfig.y ?? 0}px`,
      '--portrait-feather': `${Math.round((imageConfig.feather ?? 0.76) * 100)}%`,
    })
    : undefined

  return (
    <figure ref={portraitRef} className="about-portrait" style={style}>
      {src ? (
        <img
          key={src}
          ref={imageRef}
          src={src}
          alt={`Portrait of ${personal.name}`}
          width={894}
          height={1024}
          loading="eager"
          decoding="async"
          className="about-portrait__image"
        />
      ) : (
        <p className="about-portrait__unavailable">Portrait unavailable</p>
      )}
    </figure>
  )
}
