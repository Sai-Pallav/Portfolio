import { memo } from 'react'
import { motion } from 'framer-motion'
import { NAV_ITEMS } from '@/data/navigation'
import { personal } from '@/data/personal'
import './navbar.css'

const NavbarLinks = memo(function NavbarLinks({ activeSection, onNavClick, animation }) {
  return (
    <div className="px-5 py-3 flex items-center gap-1 whitespace-nowrap relative">
      {NAV_ITEMS.map((item, index) => {
        const isActive = activeSection === item.id
        return (
          <motion.a
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'location' : undefined}
            onClick={event => onNavClick(event, item)}
            {...animation.link(index)}
            className="relative px-4 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200 z-10 focus-visible:ring-2 focus-visible:ring-accent"
            style={{ color: isActive ? 'var(--accent)' : 'var(--text-secondary)' }}
          >
            {isActive && (
              <motion.div
                {...animation.indicator}
                className="absolute inset-0 rounded-xl -z-10"
                style={{ background: 'var(--accent-dim)' }}
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </motion.a>
        )
      })}

      <motion.div
        {...animation.divider}
        className="mx-2 w-px h-7 self-center"
        style={{ background: 'var(--border-glow)' }}
      />

      <motion.a
        href={personal.resume}
        target="_blank"
        rel="noopener noreferrer"
        {...animation.resume}
        className="relative ml-1 px-5 py-2.5 rounded-xl text-sm font-semibold overflow-hidden focus-visible:ring-2 focus-visible:ring-accent"
        style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
      >
        <motion.div
          {...animation.resumeSweep}
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.22) 50%, transparent 60%)',
          }}
        />
        <span className="relative z-10 flex items-center gap-1.5">
          Resume
          {/* Retain the original DM Sans glyph advance and baseline. */}
          <span aria-hidden="true" className={animation.reduced ? undefined : 'nav-resume-arrow'}>
            <svg aria-hidden="true" width="0.890625em" height="1lh" fill="currentColor">
              <text y="75%">↓</text>
            </svg>
          </span>
        </span>
      </motion.a>
    </div>
  )
})

export default NavbarLinks
