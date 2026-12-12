const PORT_STYLE = {
  background: 'linear-gradient(180deg, var(--accent-hover) 0%, var(--accent) 55%, color-mix(in srgb, var(--accent) 82%, #000) 100%)',
  boxShadow: '0 0 10px color-mix(in srgb, var(--accent) 35%, transparent), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
}

const SHELL_STYLE = {
  background: `
    radial-gradient(ellipse 110% 70% at 0% 0%, color-mix(in srgb, var(--accent) 18%, transparent) 0%, color-mix(in srgb, var(--accent-secondary, var(--accent)) 8%, transparent) 45%, transparent 100%),
    radial-gradient(ellipse 85% 60% at 90% 10%, color-mix(in srgb, var(--accent-secondary, var(--accent)) 5%, transparent) 0%, transparent 60%),
    radial-gradient(ellipse 90% 40% at 50% 100%, color-mix(in srgb, var(--accent) 9%, transparent) 0%, transparent 80%),
    radial-gradient(ellipse 100% 100% at 50% 50%, transparent 40%, rgba(0, 0, 0, 0.45) 100%),
    color-mix(in srgb, var(--bg-surface) 78%, #000)
  `,
  borderColor: 'var(--border)',
  borderBottom: 'none',
}

const DESKTOP_SHELL_STYLE = { ...SHELL_STYLE, backdropFilter: 'blur(12px)' }

/**
 * @param {{ variant: import('../../../data/projects.js').ProjectCardVariant, side: 'left' | 'right', children: import('react').ReactNode }} props
 */
export default function ProjectCardFrame({ variant, side, children }) {
  const isDesktop = variant === 'desktop'
  const portSide = side === 'left' ? '-right-[2.5px]' : '-left-[2.5px]'
  const shellClasses = isDesktop
    ? 'rounded-[22px] transition-shadow duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
    : 'rounded-[20px] transition-shadow duration-250'
  const frame = (
    <>
      <div
        className={`absolute top-1/2 -translate-y-1/2 w-1.5 ${isDesktop ? 'h-8' : 'h-7'} rounded-full z-20 pointer-events-none transition-shadow duration-250 border border-white/25 ${portSide}`}
        style={PORT_STYLE}
        aria-hidden="true"
      />
      <div
        className={`relative border border-b-0 overflow-hidden ${shellClasses} shadow-[0_12px_36px_-6px_rgba(0,0,0,0.65),inset_0_1px_1px_rgba(255,255,255,0.08)] hover:shadow-[0_24px_55px_-10px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.12)]`}
        style={isDesktop ? DESKTOP_SHELL_STYLE : SHELL_STYLE}
      >
        <div
          className="absolute top-0 left-0 right-0 h-px pointer-events-none"
          style={{ background: 'linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--text-primary) 14%, transparent) 10%, color-mix(in srgb, var(--text-primary) 4%, transparent) 55%, transparent 100%)' }}
          aria-hidden="true"
        />
        {children}
      </div>
    </>
  )

  return isDesktop ? (
    <div className="relative group/card transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1">
      {frame}
    </div>
  ) : frame
}
