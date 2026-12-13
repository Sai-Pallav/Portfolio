import { memo } from 'react'
import { motion } from 'framer-motion'
import { NAV_ITEMS } from '@/data/navigation'
import { personal } from '@/data/personal'
import './navbar.css'

const NavbarLinks = memo(function NavbarLinks({ activeSection, onNavClick, animation }) {
  return (
    <div className="relative grid w-[min(338px,calc(100vw-26px))] grid-cols-2 gap-1.5 px-5 py-3 whitespace-nowrap md:flex md:w-auto md:items-center md:gap-1">
      {NAV_ITEMS.map((item, index) => {
        const isActive = activeSection === item.id
        return (
          <motion.a
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'location' : undefined}
            onClick={event => onNavClick(event, item)}
            {...animation.link(index)}
            className="relative px-4 py-2.5 rounded-xl text-center text-sm font-medium transition-colors duration-200 z-10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            style={{ color: isActive ? 'var(--nav-active-text)' : 'var(--text-secondary)' }}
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
        className="col-span-2 my-2 h-px w-full self-center md:mx-2 md:my-0 md:h-7 md:w-px"
        style={{ background: 'var(--border-glow)' }}
      />

      <motion.a
        href={personal.resume}
        target="_blank"
        rel="noopener noreferrer"
        {...animation.resume}
        className="group relative col-span-2 w-full md:ml-1 md:w-auto px-5 py-2.5 rounded-xl text-sm font-semibold overflow-hidden focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
      >
        <span aria-hidden="true" className="nav-resume-sheen absolute inset-0 pointer-events-none" />
        <span className="relative z-10 flex items-center justify-center gap-1.5">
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
