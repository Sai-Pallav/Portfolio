import { memo } from 'react'
import { useReducedMotion } from 'framer-motion'
import { ThreeDMarquee } from '@/components/ui/3d-marquee'
import { SKILL_MARQUEE_COLUMNS } from '@/data/skills'
import { cn } from '@/lib/utils'
import { MARQUEE_SCROLL_CONFIG } from './skillsConfig'
import {
  buildMarqueeColumnEntries,
  getDeviconUrl,
  getPrimaryTag,
  isDarkSkillIcon,
} from './skillUtils'

const MARQUEE_COLUMNS = buildMarqueeColumnEntries(SKILL_MARQUEE_COLUMNS)
const MARQUEE_HEADERS = SKILL_MARQUEE_COLUMNS.map((column) => column.title)

const LABEL_TEXT_STYLE = {
  fontSize: '9px',
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: 'rgba(255,255,255,0.65)',
  maxWidth: `${MARQUEE_SCROLL_CONFIG.TILE_SIZE - 16}px`,
  wordBreak: 'break-word',
}

function getSkillHoverPayload(item) {
  return item?.skill ?? null
}

function getSkillAriaLabel(item, slotIndex) {
  const skill = item?.skill
  if (!skill) {
    return `Technology icon ${slotIndex + 1}`
  }
  const unit = skill.years === 1 ? 'year' : 'years'
  return `${skill.name}, ${skill.years} ${unit} of experience. Focus: ${skill.project || 'General application'}`
}

function hideBrokenIcon(e) {
  e.currentTarget.style.opacity = '0'
}

function renderSkillCardContent(item, { shouldEagerLoad = false } = {}) {
  const skill = item?.skill
  const image = item?.url || (skill?.icon ? getDeviconUrl(skill.icon) : '')
  const isDark = isDarkSkillIcon(skill?.icon)
  const isPrimary = skill?.level === 'primary'
  const iconSize = skill?.label ? 48 : 80

  return (
    <>
      <div
        className={cn(
          'skills-marquee-icon-wrap relative z-10 flex items-center justify-center pointer-events-none',
          skill?.label ? 'size-12' : 'size-20',
          !isPrimary && 'skills-marquee-icon-wrap--secondary',
        )}
      >
        <img
          src={image}
          alt=""
          width={iconSize}
          height={iconSize}
          loading={shouldEagerLoad ? 'eager' : 'lazy'}
          decoding="async"
          onError={hideBrokenIcon}
          className={cn(
            'skills-marquee-icon relative z-10 w-full h-full object-contain pointer-events-none',
            !isPrimary && 'skills-marquee-icon--secondary',
            isDark && 'skills-marquee-icon--dark',
          )}
        />
      </div>

      {skill?.label && (
        <div
          className="z-10 px-2 text-center leading-tight mt-1.5 pointer-events-none"
          style={LABEL_TEXT_STYLE}
        >
          {skill.label}
        </div>
      )}
    </>
  )
}

function renderSkillTooltip(skill) {
  const isDark = isDarkSkillIcon(skill?.icon)
  const primaryTag = getPrimaryTag(skill?.tag)

  return (
    <div className="relative z-10 flex flex-col gap-2.5 font-body text-left">
      {/* Header: Skill Name & Icon */}
      <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          {skill.icon && (
            <div className="w-6.5 h-6.5 rounded-lg bg-white/[0.05] border border-white/10 p-1 flex items-center justify-center shrink-0 shadow-inner">
              <img
                src={getDeviconUrl(skill.icon)}
                alt=""
                width={16}
                height={16}
                className="w-full h-full object-contain opacity-95"
                style={{ filter: isDark ? 'invert(1)' : 'none' }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
              />
            </div>
          )}
          <span className="font-semibold text-sm tracking-tight text-white/95 truncate">
            {skill.name}
          </span>
        </div>
      </div>

      {/* Bottom Metadata: Tag & Focus */}
      <div className="flex flex-col gap-1 pt-0.5">
        {primaryTag && (
          <div className="text-[10px] font-mono text-[var(--accent)] font-medium uppercase tracking-wider opacity-90">
            #{primaryTag}
          </div>
        )}
        {skill.project && (
          <div className="text-xs truncate leading-tight">
            <span className="text-white/40 text-[10px] font-mono uppercase tracking-wider mr-1.5">
              FOCUS:
            </span>
            <span className="font-medium text-white/90">{skill.project}</span>
          </div>
        )}
      </div>
    </div>
  )
}

const SkillsMarquee = memo(function SkillsMarquee({ isActive = true }) {
  const prefersReducedMotion = Boolean(useReducedMotion())

  return (
    <div className="mx-auto w-full max-w-7xl relative">
      <ThreeDMarquee
        images={MARQUEE_COLUMNS}
        columnHeaders={MARQUEE_HEADERS}
        isActive={isActive}
        prefersReducedMotion={prefersReducedMotion}
        renderCardContent={renderSkillCardContent}
        renderTooltip={renderSkillTooltip}
        getItemAriaLabel={getSkillAriaLabel}
        getHoverPayload={getSkillHoverPayload}
      />
    </div>
  )
})

export default SkillsMarquee
