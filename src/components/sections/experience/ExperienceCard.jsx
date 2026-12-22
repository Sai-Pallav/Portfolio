import { memo } from 'react'

/**
 * Experience Card - Vertical cards displayed on mobile viewport.
 * Represents a single career milestone.
 * 
 * @param {{
 *   exp: import('@/data/experience').ExperienceItem,
 *   index: number,
 *   total: number
 * }} props
 */
const ExperienceCard = memo(function ExperienceCard({ exp, index, total }) {
  return (
    <article
      className="group relative rounded-3xl p-8 md:p-10 bg-gradient-to-br from-surface/85 via-raised/70 to-surface/85 backdrop-blur-md border border-white/10 overflow-hidden shadow-2xl shadow-black/40"
      aria-label={`${exp.role} at ${exp.company}`}
    >
      {/* Animated gradient background on hover */}
      <div className="absolute inset-0 bg-gradient-to-br from-accent/5 via-transparent to-accent-hover/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

      {/* Glowing border on hover (compositor opacity transition only) */}
      <div
        className="absolute inset-0 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{
          backgroundImage: 'linear-gradient(45deg, var(--accent), var(--accent-hover), var(--accent))',
        }}
      >
        <div className="absolute inset-[1px] rounded-3xl bg-surface/95" />
      </div>

      {/* Card number indicator */}
      <div className="absolute top-6 right-6 font-mono text-xs tracking-widest text-muted/40" aria-hidden="true">
        <span className="text-accent/60">{String(index + 1).padStart(2, '0')}</span>
        <span className="text-muted/30 mx-2">/</span>
        <span className="text-muted/40">{String(total).padStart(2, '0')}</span>
      </div>

      <div className="relative z-10">
        {/* Header section */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 mb-8">
          <div className="flex-1 min-w-0">
            <h3 className="font-heading text-3xl md:text-4xl font-bold text-[var(--text-heading)] mb-3 leading-tight group-hover:text-accent transition-colors duration-300">
              {exp.role}
            </h3>
            <div className="flex items-center gap-4 flex-wrap">
              <p className="text-accent font-bold text-xl md:text-2xl">{exp.company}</p>
            </div>
          </div>

          {/* Duration badge (solid theme surface without nested backdrop-blur) */}
          <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-raised/85 bg-gradient-to-r from-accent/10 to-accent-hover/10 border border-accent/20 text-secondary text-sm font-mono flex-shrink-0 self-start">
            <svg
              className="w-5 h-5 text-accent"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <time className="font-medium">{exp.duration}</time>
          </div>
        </div>

        {/* Divider */}
        <div className="h-1 rounded-full bg-gradient-to-r from-transparent via-accent/30 to-transparent mb-8" aria-hidden="true" />

        {/* Bullet points */}
        <ul className="space-y-4 mb-8" role="list">
          {exp.bullets.map((bullet) => (
            <li key={bullet} className="flex items-start gap-4 text-secondary text-base md:text-lg leading-relaxed">
              <div className="flex-shrink-0 mt-1">
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
              <span className="group-hover:text-[var(--text-heading)] transition-colors duration-300">{bullet}</span>
            </li>
          ))}
        </ul>

        {/* Technologies */}
        <div className="flex flex-wrap gap-3" role="list" aria-label="Technologies used">
          {exp.tech.map((tech) => (
            <span
              key={tech}
              role="listitem"
              className="inline-flex items-center px-4 py-2 bg-raised/75 bg-gradient-to-r from-accent/10 to-accent-hover/10 text-accent text-sm font-medium rounded-xl border border-accent/20 hover:border-accent/40 transition-colors duration-300"
            >
              {tech}
            </span>
          ))}
        </div>
      </div>
    </article>
  )
})

export default ExperienceCard
