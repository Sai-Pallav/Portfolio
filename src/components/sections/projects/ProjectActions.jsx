const DESKTOP_SOURCE_STYLE = {
  background: 'rgba(255, 255, 255, 0.03)',
  color: 'rgba(255, 255, 255, 0.75)',
  border: '1px solid rgba(255, 255, 255, 0.07)',
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
}

const MOBILE_SOURCE_STYLE = {
  background: 'rgba(255, 255, 255, 0.03)',
  color: 'rgba(255, 255, 255, 0.75)',
  borderColor: 'rgba(255, 255, 255, 0.07)',
}

const LIVE_STYLE = { background: 'var(--accent)', color: 'var(--accent-contrast)' }

const DESKTOP_SOURCE_CLASSES = 'flex-1 py-2.5 px-4 rounded-xl text-[11px] font-mono font-medium tracking-wider uppercase transition-[translate,box-shadow] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] text-center flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-black hover:-translate-y-0.5 hover:bg-white/[0.07] hover:border-white/[0.14] hover:text-white'
const MOBILE_SOURCE_CLASSES = 'flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold font-mono tracking-wider uppercase transition-[scale,box-shadow] duration-200 border text-center flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 active:scale-95 shadow-[0_2px_8px_rgba(0,0,0,0.3)] hover:bg-white/[0.07] hover:border-white/[0.14] hover:text-white'
const DESKTOP_LIVE_CLASSES = 'flex-1 py-2.5 px-4 rounded-xl text-[11px] font-mono font-semibold tracking-wider uppercase transition-[translate,filter,box-shadow] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] text-center flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-black hover:-translate-y-0.5 hover:brightness-110 shadow-[0_4px_16px_var(--accent-dim)] hover:shadow-[0_6px_22px_var(--accent-dim)]'
const MOBILE_LIVE_CLASSES = 'flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold font-mono tracking-wider uppercase transition-[scale,box-shadow] duration-200 text-center flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 active:scale-95 shadow-[0_4px_16px_var(--accent-dim)] hover:shadow-[0_6px_22px_var(--accent-dim)] active:shadow-[0_4px_8px_var(--accent-dim)]'

function LiveIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  )
}

/**
 * @param {{ github?: string, live?: string, title: string, variant: import('../../../data/projects.js').ProjectCardVariant }} props
 */
export default function ProjectActions({ github, live, title, variant }) {
  const isDesktop = variant === 'desktop'
  const useNativeCursor = isDesktop ? true : undefined

  return (
    <div className={isDesktop ? 'flex items-center gap-3' : 'flex gap-2'}>
      {github && (
        <a
          href={github}
          target="_blank"
          rel="noopener noreferrer"
          className={isDesktop ? DESKTOP_SOURCE_CLASSES : MOBILE_SOURCE_CLASSES}
          style={isDesktop ? DESKTOP_SOURCE_STYLE : MOBILE_SOURCE_STYLE}
          data-custom-cursor-ignore={useNativeCursor}
          aria-label={`View source code for ${title}`}
        >
          <svg className={isDesktop ? 'w-3.5 h-3.5 transition-transform duration-300' : 'w-3.5 h-3.5 opacity-70'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
          </svg>
          {isDesktop ? 'Source' : 'Code'}
        </a>
      )}
      {live && (
        <a
          href={live}
          target="_blank"
          rel="noopener noreferrer"
          className={isDesktop ? DESKTOP_LIVE_CLASSES : MOBILE_LIVE_CLASSES}
          style={LIVE_STYLE}
          data-custom-cursor-ignore={useNativeCursor}
          aria-label={`View live demo of ${title}`}
        >
          {isDesktop ? 'Live Demo' : <LiveIcon />}
          {isDesktop ? <LiveIcon /> : 'Live'}
        </a>
      )}
    </div>
  )
}
