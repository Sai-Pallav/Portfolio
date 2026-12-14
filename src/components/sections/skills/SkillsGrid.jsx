import { memo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { skills } from '@/data/skills'
import { GRID_CONTAINER_VARIANTS } from './skillsConfig'
import SkillCategoryCard from './SkillCategoryCard'

const REDUCED_GRID_VARIANTS = {
  hidden: {},
  visible: { transition: { staggerChildren: 0 } },
}

const SkillsGrid = memo(function SkillsGrid() {
  const prefersReducedMotion = Boolean(useReducedMotion())

  return (
    <motion.div
      variants={prefersReducedMotion ? REDUCED_GRID_VARIANTS : GRID_CONTAINER_VARIANTS}
      initial={prefersReducedMotion ? false : 'hidden'}
      animate="visible"
      className="skills-grid grid w-full gap-[clamp(0.875rem,2vw,2rem)]"
    >
      {Object.entries(skills).map(([categoryKey, categoryItems]) => {
        if (!categoryItems || categoryItems.length === 0) return null

        return (
          <SkillCategoryCard
            key={categoryKey}
            categoryKey={categoryKey}
            items={categoryItems}
            prefersReducedMotion={prefersReducedMotion}
          />
        )
      })}
    </motion.div>
  )
})

export default SkillsGrid
