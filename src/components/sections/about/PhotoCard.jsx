import { useEffect, useRef, useState } from 'react'
import portraitPng from '@/assets/about-portrait.png'
import portrait480 from '@/assets/about-portrait-480.webp'
import portrait768 from '@/assets/about-portrait-768.webp'
import portraitWebp from '@/assets/about-portrait.webp'
import { personal } from '@/data/personal'
import { PORTRAIT_REFERENCE } from './aboutConfig'

const portraitSources = [portraitWebp, portraitPng]
/**
 * Phones get a smaller file. From 768px up it is always the full one, which the cube wall also draws.
 * On phones the portrait takes what height the copy leaves, hence the vh.
 */
const portraitSrcSet = `${portrait480} 480w, ${portrait768} 768w, ${portraitWebp} 894w`
const portraitSizes = '(min-width: 768px) 894px, (min-width: 560px) 58vw, min(72vw, 30vh)'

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
    let reported = ''
    const report = () => {
      if (!current || image.currentSrc === reported) return
      reported = image.currentSrc
      onReady({ src: reported, width: image.naturalWidth, height: image.naturalHeight })
    }
    // A wider window can switch to a larger file later.
    const onLoad = () => { image.decode().then(report, () => {}) }
    image.addEventListener('load', onLoad)
    image.decode().then(
      report,
      () => {
        if (!current) return
        if (sourceIndex === portraitSources.length - 1) onReady({ src: null })
        setSourceIndex(sourceIndex + 1)
      },
    )
    return () => {
      current = false
      image.removeEventListener('load', onLoad)
    }
  }, [onReady, sourceIndex, src])

  const style = imageConfig
    ? /** @type {import('react').CSSProperties} */ ({
      '--portrait-scale': String(imageConfig.scale ?? 1),
      '--portrait-x': String((imageConfig.x ?? 0) / PORTRAIT_REFERENCE.width),
      '--portrait-y': String((imageConfig.y ?? 0) / PORTRAIT_REFERENCE.height),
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
          srcSet={src === portraitWebp ? portraitSrcSet : undefined}
          sizes={src === portraitWebp ? portraitSizes : undefined}
          alt={`Portrait of ${personal.name}`}
          width={894}
          height={1024}
          loading="eager"
          decoding="async"
          fetchPriority="low"
          className="about-portrait__image"
        />
      ) : (
        <p className="about-portrait__unavailable">Portrait unavailable</p>
      )}
    </figure>
  )
}
