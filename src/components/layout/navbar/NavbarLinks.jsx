import { memo } from 'react'
import { motion } from 'framer-motion'
import { NAV_ITEMS } from '@/data/navigation'
import { personal } from '@/data/personal'
import './navbar.css'

const NavbarLinks = memo(function NavbarLinks({ activeSection, onNavClick, animation }) {
  return (
    <div className="relative grid w-[min(344px,calc(100vw-28px))] grid-cols-2 gap-1.5 p-2.5 whitespace-nowrap md:flex md:w-auto md:items-center md:gap-2 md:p-[7px]">
      {NAV_ITEMS.map((item, index) => {
        const isActive = activeSection === item.id
        return (
          <motion.a
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'location' : undefined}
            onClick={event => onNavClick(event, item)}
            {...animation.link(index)}
            className={`nav-link${isActive ? ' nav-link--active' : ''} relative flex h-[42px] items-center justify-center rounded-full px-5 text-center text-[14px] font-medium leading-none tracking-[-0.01em] transition-colors duration-200 z-10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]`}
          >
            {isActive && (
              <motion.div
                {...animation.indicator}
                className="nav-active-pill absolute inset-0 rounded-full -z-10"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </motion.a>
        )
      })}

      <motion.div
        {...animation.divider}
        className="nav-divider col-span-2 my-1 h-px w-full self-center shrink-0 md:mx-3 md:my-0 md:h-5 md:w-px"
      />

      <motion.a
        href={personal.resume}
        target="_blank"
        rel="noopener noreferrer"
        {...animation.resume}
        className="nav-resume-btn group relative col-span-2 flex h-[42px] w-full md:w-auto items-center justify-center px-6 rounded-full text-[14px] font-semibold leading-none tracking-[-0.01em] overflow-hidden focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
      >
        <span aria-hidden="true" className="nav-resume-sheen absolute inset-0 pointer-events-none" />
        <span className="relative z-10 flex items-center justify-center gap-1.5 leading-none">
          <span>Resume</span>
          <span aria-hidden="true" className="nav-resume-arrow">
            <svg
              aria-hidden="true"
              className="block"
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 3.5v9" />
              <path d="m4.25 8.75 3.75 3.75 3.75-3.75" />
            </svg>
          </span>
        </span>
      </motion.a>
    </div>
  )
})

export default NavbarLinks
