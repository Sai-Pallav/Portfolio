import { useRef, useState, useEffect, memo } from "react";
import { motion, useScroll, useInView } from "framer-motion";
import TimelineNode from "./TimelineNode";
import { getMobileJunctionProgress } from "./timelineAnimation";

const CATEGORY_LABELS = {
  fullstack: {
    label: 'Full Stack',
    icon: (
      <svg className="w-3 h-3 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    )
  },
  ml: {
    label: 'Machine Learning',
    icon: (
      <svg className="w-3 h-3 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
        <path d="M12 6v12M6 12h12" />
      </svg>
    )
  },
  systems: {
    label: 'Systems',
    icon: (
      <svg className="w-3 h-3 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    )
  },
  devops: {
    label: 'DevOps',
    icon: (
      <svg className="w-3 h-3 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </svg>
    )
  }
};

const MobileTimelineCard = memo(function MobileTimelineCard({
  project,
  index,
  totalProjects,
  lineProgress,
  isLinked,
}) {
  const cardRef = useRef(null);
  const isInView = useInView(cardRef, { once: true, margin: "-100px 0px" });
  const junctionProgress = getMobileJunctionProgress(index, totalProjects);
  const [timelineReached, setTimelineReached] = useState(false);

  useEffect(() => {
    if (!lineProgress) {
      setTimelineReached(true);
      return;
    }
    if (lineProgress.get() >= junctionProgress) {
      setTimelineReached(true);
      return;
    }
    const unsubscribe = lineProgress.on("change", (latest) => {
      if (latest >= junctionProgress) {
        setTimelineReached(true);
      }
    });
    return () => unsubscribe();
  }, [lineProgress, junctionProgress]);

  const hasAwakened = isLinked || (isInView && timelineReached);
  const catInfo = CATEGORY_LABELS[project.category] || { label: 'Project', icon: null };

  // Track scroll position of this item relative to the viewport
  const { scrollYProgress } = useScroll({
    target: cardRef,
    offset: ["start end", "end start"],
  });

  return (
    <div
      ref={cardRef}
      id={project.anchor}
      tabIndex={project.anchor ? -1 : undefined}
      aria-label={project.anchor ? project.title : undefined}
      role={project.anchor ? "region" : undefined}
      className={`relative pl-10 group/item${isLinked ? " scroll-mt-24" : ""}`}
    >
      {/* Clickable Orb Smooth-Scroll Navigation Point */}
      <button
        onClick={() => {
          cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        className="absolute left-[11px] top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center pointer-events-auto cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-black rounded-full transition-transform hover:scale-110 active:scale-95"
        aria-label={`Scroll to ${project.title}`}
      >
        <TimelineNode scrollYProgress={scrollYProgress} hasAwakened={hasAwakened} />
      </button>

      {/* Branch connector with viewport entrance animation */}
      <motion.div
        className="absolute left-[11px] top-1/2 -translate-y-1/2 pointer-events-none z-10"
        style={{
          width: "29px",
          height: "4px",
          originX: 0,
        }}
        initial={{ scaleX: 0, opacity: 0 }}
        animate={hasAwakened ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0 }}
        transition={{
          duration: hasAwakened ? 0.4 : 0,
          delay: hasAwakened ? 0.5 : 0,
          ease: [0.22, 1, 0.36, 1],
        }}
        aria-hidden="true"
      >
        <svg
          style={{ width: "29px", height: "4px", overflow: "visible", display: "block" }}
          viewBox="0 0 29 4"
          preserveAspectRatio="none"
        >
          <line
            x1="0"
            y1="2"
            x2="29"
            y2="2"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            style={{ opacity: 0.6 }}
          />
        </svg>
      </motion.div>

      {/* Card with viewport entrance animation */}
      <motion.div
        className="relative"
        initial={isLinked ? false : { opacity: 0, x: 20, scale: 0.96 }}
        animate={hasAwakened ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0, x: 20, scale: 0.96 }}
        transition={isLinked ? { duration: 0 } : {
          duration: hasAwakened ? 0.5 : 0,
          delay: hasAwakened ? 0.9 : 0,
          ease: [0.16, 1, 0.3, 1],
        }}
      >
        {/* Connection edge accent line (outside overflow-hidden and card border so it centers cleanly on the card edge) */}
        <div
          className="absolute top-1/2 -translate-y-1/2 -left-[1.5px] w-1 h-10 rounded-full z-20 pointer-events-none border border-[var(--accent)]/30 transition-all duration-250"
          style={{
            background: "linear-gradient(to bottom, var(--accent), var(--accent-hover))",
            boxShadow: "inset 0 1px 1px rgba(255, 255, 255, 0.3)",
          }}
          aria-hidden="true"
        />

        <div
          className="relative rounded-[20px] border border-b-0 overflow-hidden transition-all duration-250 shadow-[0_12px_36px_-6px_rgba(0,0,0,0.65)] hover:shadow-[0_24px_55px_-10px_rgba(0,0,0,0.85)]"
          style={{
            background: `
              radial-gradient(ellipse 110% 70% at 0% 0%, color-mix(in srgb, var(--accent) 18%, transparent) 0%, color-mix(in srgb, var(--accent-secondary, var(--accent)) 8%, transparent) 45%, transparent 100%),
              radial-gradient(ellipse 85% 60% at 90% 10%, color-mix(in srgb, var(--accent-secondary, var(--accent)) 5%, transparent) 0%, transparent 60%),
              radial-gradient(ellipse 90% 40% at 50% 100%, color-mix(in srgb, var(--accent) 9%, transparent) 0%, transparent 80%),
              radial-gradient(ellipse 100% 100% at 50% 50%, transparent 40%, rgba(0, 0, 0, 0.45) 100%),
              color-mix(in srgb, var(--bg-surface) 78%, #000)
            `,
            borderColor: 'var(--border)',
            borderBottom: 'none',
            backdropFilter: "blur(12px)",
            boxShadow: "0 12px 36px -6px rgba(0, 0, 0, 0.65), inset 0 1px 1px rgba(255, 255, 255, 0.08)",
          }}
        >
          {/* Directional top-left rim highlight */}
          <div
            className="absolute top-0 left-0 right-0 h-px pointer-events-none"
            style={{ background: 'linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--text-primary) 14%, transparent) 10%, color-mix(in srgb, var(--text-primary) 4%, transparent) 55%, transparent 100%)' }}
            aria-hidden="true"
          />

          {/* Category badge */}
          <div
            className="absolute top-11 right-3 z-20 flex items-center gap-1 px-2 py-0.5 rounded-md border"
            style={{
              background: 'rgba(10, 10, 12, 0.75)',
              borderColor: 'rgba(255, 255, 255, 0.08)',
              backdropFilter: 'blur(8px)',
            }}
          >
            {catInfo.icon}
            <span className="font-mono text-[8px] tracking-[0.12em] uppercase text-white/60">
              {catInfo.label}
            </span>
          </div>

          {/* Project Image Container */}
          <div
            className="relative h-40 overflow-hidden isolate"
            style={{
              clipPath: "inset(0)",
              WebkitClipPath: "inset(0)",
              transform: "translateZ(0)",
              background:
                "linear-gradient(135deg, var(--accent-dim), rgba(0,0,0,0.3))",
            }}
          >
            {/* macOS Style HUD Mockup Bar */}
            <div className="absolute top-0 left-0 right-0 h-7 bg-black/40 backdrop-blur-md border-b border-white/[0.03] flex items-center justify-between px-3 z-20">
              {/* macOS Window dots */}
              <div className="flex items-center gap-1.2" aria-hidden="true">
                <span className="w-2 h-2 rounded-full border border-black/10 shadow-sm" style={{ background: "radial-gradient(circle at 30% 30%, #ff7b72, #ff5f56)" }} />
                <span className="w-2 h-2 rounded-full border border-black/10 shadow-sm" style={{ background: "radial-gradient(circle at 30% 30%, #ffde6a, #ffbd2e)" }} />
                <span className="w-2 h-2 rounded-full border border-black/10 shadow-sm" style={{ background: "radial-gradient(circle at 30% 30%, #46e35c, #27c93f)" }} />
              </div>

              {/* Secure URL Bar Capsule */}
              <div className="flex items-center gap-1.5 px-3 py-0.5 rounded border border-white/[0.06] text-white/40 bg-[#070708]/30 text-[8px] font-mono max-w-[60%] truncate">
                <svg className="w-2.5 h-2.5 text-white/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span className="truncate">saipallav.dev/projects/{project.title.toLowerCase().replace(/\s+/g, '-')}</span>
              </div>

              {/* Spacer */}
              <div className="w-8 h-1" aria-hidden="true" />
            </div>

            <img
              src={project.image}
              alt={`Screenshot of ${project.title}`}
              className="w-full h-full object-cover transition-transform duration-1000 ease-out group-hover/item:scale-105"
              style={{
                willChange: "transform",
              }}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                e.target.style.display = "none";
              }}
            />
            {/* Smooth image-to-content transition with extended opaque bottom to eliminate subpixel seam bleed */}
            <div
              className="absolute inset-x-0 top-0 -bottom-1 pointer-events-none z-10"
              style={{
                background: 'linear-gradient(to bottom, transparent 35%, color-mix(in srgb, var(--bg-surface) 40%, transparent) 65%, color-mix(in srgb, var(--bg-surface) 78%, #000) 88%, color-mix(in srgb, var(--bg-surface) 78%, #000) 100%)',
              }}
            />

            {/* Featured badge */}
            {project.featured && (
              <div
                className="absolute top-11 left-3 px-2.5 py-0.5 rounded-md text-[8px] font-mono tracking-[0.12em] uppercase flex items-center gap-1.5 z-20 border border-[var(--accent)]/30"
                style={{
                  background: "rgba(10, 10, 12, 0.75)",
                  color: "var(--accent)",
                  backdropFilter: "blur(8px)",
                }}
              >
                <span className="relative flex h-1.2 w-1.2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.2 w-1.2 bg-[var(--accent)]"></span>
                </span>
                Featured
              </div>
            )}
          </div>

          <div
            className="p-4 relative z-10 -mt-px"
            style={{
              background: `
                radial-gradient(ellipse 90% 70% at 0% 0%, color-mix(in srgb, var(--accent) 8%, transparent) 0%, transparent 65%),
                color-mix(in srgb, var(--bg-surface) 78%, #000)
              `,
            }}
          >
            <span className="font-mono text-[9px] tracking-[0.22em] text-white/40 uppercase">
              PROJECT {String(index + 1).padStart(2, "0")} — {project.date}
            </span>
            <h3
              className="font-heading text-lg font-bold mt-1 mb-1.5 text-white/95 group-hover/item:text-[var(--accent)] transition-colors duration-300"
            >
              {project.title}
            </h3>

            {/* Mobile Case-Study Outcome Pill */}
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 mb-3">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border border-[var(--accent)]/30 bg-[var(--accent-dim)] text-[8px] font-mono font-bold uppercase tracking-wider text-[var(--accent)] shadow-[0_0_8px_var(--accent-dim)]">
                Outcome: {project.highlights[0]}
              </span>
            </div>

            <p
              className="text-xs leading-relaxed mb-3.5 text-white/70"
            >
              {project.description}
            </p>

            {/* Tech tags */}
            <div className="flex flex-wrap gap-1.5 mb-4">
              {project.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 text-[9px] font-mono rounded-md border transition-colors duration-300"
                  style={{
                    color: "rgba(255, 255, 255, 0.6)",
                    background: "rgba(255, 255, 255, 0.025)",
                    borderColor: "rgba(255, 255, 255, 0.06)",
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Divider */}
            <div
              className="h-[1px] w-full mb-4"
              style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.08) 15%, rgba(255, 255, 255, 0.08) 85%, transparent 100%)' }}
            />

            {/* CTA Buttons */}
            <div className="flex gap-2">
              {project.github && (
                <a
                  href={project.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold font-mono tracking-wider uppercase transition-all duration-200 border text-center flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 active:scale-95 shadow-[0_2px_8px_rgba(0,0,0,0.3)] hover:bg-white/[0.07] hover:border-white/[0.14] hover:text-white"
                  style={{
                    background: "rgba(255, 255, 255, 0.03)",
                    color: "rgba(255, 255, 255, 0.75)",
                    borderColor: "rgba(255, 255, 255, 0.07)",
                  }}
                  aria-label={`View source code for ${project.title}`}
                >
                  <svg className="w-3.5 h-3.5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
                  </svg>
                  Code
                </a>
              )}
              {project.live && (
                <a
                  href={project.live}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold font-mono tracking-wider uppercase transition-all duration-200 text-center flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 active:scale-95 shadow-[0_4px_16px_var(--accent-dim)] hover:shadow-[0_6px_22px_var(--accent-dim)] active:shadow-[0_4px_8px_var(--accent-dim)]"
                  style={{
                    background: "var(--accent)",
                    color: "var(--accent-contrast)",
                  }}
                  aria-label={`View live demo of ${project.title}`}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
                  Live
                </a>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
});

export default MobileTimelineCard;
