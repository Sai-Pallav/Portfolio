import { memo } from 'react'
import { motion } from 'framer-motion'
import { SKILL_CATEGORY_LABELS } from '@/data/skills'
import { GRID_CATEGORY_CARD_VARIANTS } from './skillsConfig'
import SkillItemCard from './SkillItemCard'

const REDUCED_CATEGORY_CARD_VARIANTS = {
  hidden: { opacity: 1, y: 0, scale: 1 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0 } },
}

/**
 * Category card container displaying a group of skills in the grid view.
 *
 * @param {{
 *   categoryKey: import('@/data/skills').SkillCategoryKey,
 *   items: import('@/data/skills').SkillItem[],
 *   prefersReducedMotion?: boolean
 * }} props
 */
const SkillCategoryCard = memo(function SkillCategoryCard({
  categoryKey,
  items,
  prefersReducedMotion = false,
}) {
  return (
    <motion.div
      variants={prefersReducedMotion ? REDUCED_CATEGORY_CARD_VARIANTS : GRID_CATEGORY_CARD_VARIANTS}
      className="flex min-w-0 flex-col gap-[clamp(0.75rem,1.5vw,1.25rem)] bg-[var(--bg-surface)]/95 sm:bg-[var(--bg-surface)]/80 border border-white/5 p-[clamp(0.875rem,2vw,1.5rem)] rounded-2xl sm:rounded-3xl sm:backdrop-blur-md relative overflow-hidden group hover:border-white/10 hover:bg-[var(--bg-raised)]/60 transition-[border-color,background-color,box-shadow] duration-500 shadow-[0_16px_32px_rgba(0,0,0,0.4)]"
    >
      {/* Decorative background accent glow */}
      <div className="absolute -right-8 -top-8 w-24 h-24 bg-[var(--accent)] opacity-[0.03] blur-2xl rounded-full group-hover:opacity-10 group-hover:scale-125 transition-[transform,opacity] duration-500 pointer-events-none" />

      <h3 className="text-sm sm:text-base font-bold text-[var(--text-heading)] border-b border-white/5 pb-3 flex items-center justify-between gap-2 tracking-wide uppercase font-heading">
        <span>{SKILL_CATEGORY_LABELS[categoryKey] || categoryKey}</span>
        <span className="shrink-0 text-xs px-2.5 py-0.5 bg-white/5 border border-white/10 rounded-full font-mono font-medium text-[var(--text-secondary)]">
          {items.length}
          <span className="sr-only"> skills</span>
        </span>
      </h3>

      <div className="flex flex-col gap-2.5 sm:gap-3">
        {items.map((item) => (
          <SkillItemCard key={item.name} item={item} />
        ))}
      </div>
    </motion.div>
  )
})

export default SkillCategoryCard
