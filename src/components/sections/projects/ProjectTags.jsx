import { MOBILE_TAG_LIMIT } from './projectsConfig.js'

const TAG_STYLE = {
  color: 'rgba(255, 255, 255, 0.6)',
  background: 'rgba(255, 255, 255, 0.025)',
  borderColor: 'rgba(255, 255, 255, 0.06)',
}

/**
 * @param {{ tags: string[], variant: import('../../../data/projects.js').ProjectCardVariant, maxTags?: number }} props
 */
export default function ProjectTags({ tags, variant, maxTags = variant === 'mobile' ? MOBILE_TAG_LIMIT : undefined }) {
  const isDesktop = variant === 'desktop'
  const visibleTags = maxTags === undefined ? tags : tags.slice(0, maxTags)
  const tagClasses = isDesktop
    ? 'px-2.5 py-1 text-[10px] tracking-wide transition-colors'
    : 'px-2 py-0.5 text-[9px] transition-colors'

  return (
    <div className={`flex flex-wrap gap-1.5 ${isDesktop ? 'mb-6' : 'mb-4'}`}>
      {visibleTags.map((tag) => (
        <span key={tag} className={`${tagClasses} font-mono rounded-md border duration-300`} style={TAG_STYLE}>
          {tag}
        </span>
      ))}
    </div>
  )
}
