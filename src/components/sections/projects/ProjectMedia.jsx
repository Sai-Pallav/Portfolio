import { getProjectImageSrcSet } from './projectUtils.js'
import { BRANCH_WIDTH, TIMELINE_GEOMETRY } from './projectsConfig.js'

const MOBILE_MEDIA_SIZES = 'calc(100vw - 90px)'
// Half the timeline width, minus its half-padding, the card borders, the branch and the outer gutter.
const DESKTOP_MEDIA_SIZES = `calc(min(50vw, 640px) - 26px - ${BRANCH_WIDTH}px - ${TIMELINE_GEOMETRY.OUTER_GUTTER})`

const MEDIA_BACKGROUND = 'linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0.3))'
const MEDIA_CLIP_STYLE = {
  clipPath: 'inset(0)',
  WebkitClipPath: 'inset(0)',
  transform: 'translateZ(0)',
}

/**
 * @param {{ variant: import('../../../data/projects.js').ProjectCardVariant, image: string, title: string, overlay?: { beforeImage?: import('react').ReactNode, afterImage?: import('react').ReactNode } }} props
 */
export default function ProjectMedia({ variant, image, title, overlay }) {
  const isDesktop = variant === 'desktop'
  const srcSet = getProjectImageSrcSet(image)
  const zoomClasses = isDesktop
    ? 'duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/card:scale-[1.03]'
    : 'duration-1000 ease-out group-hover/item:scale-105'

  return (
    <div
      className={`relative ${isDesktop ? 'h-48' : 'h-40'} overflow-hidden isolate`}
      style={isDesktop ? MEDIA_CLIP_STYLE : { ...MEDIA_CLIP_STYLE, background: MEDIA_BACKGROUND }}
    >
      {isDesktop && <div className="absolute inset-0" style={{ background: MEDIA_BACKGROUND }} />}
      {overlay?.beforeImage}
      <img
        sizes={srcSet ? (isDesktop ? DESKTOP_MEDIA_SIZES : MOBILE_MEDIA_SIZES) : undefined}
        srcSet={srcSet}
        src={image}
        width={1024}
        height={1024}
        alt={`Screenshot of ${title}`}
        className={`w-full h-full object-cover transition-transform ${zoomClasses}`}
        style={{ willChange: 'transform' }}
        loading="lazy"
        decoding="async"
        onError={(e) => {
          e.currentTarget.style.display = 'none'
        }}
      />
      <div
        className="absolute inset-x-0 top-0 -bottom-1 pointer-events-none z-10"
        style={{
          background: 'linear-gradient(to bottom, transparent 35%, color-mix(in srgb, var(--bg-surface) 40%, transparent) 65%, color-mix(in srgb, var(--bg-surface) 78%, #000) 88%, color-mix(in srgb, var(--bg-surface) 78%, #000) 100%)',
        }}
      />
      {overlay?.afterImage}
    </div>
  )
}
