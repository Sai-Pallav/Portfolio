import { memo } from "react";
import { motion } from "framer-motion";
import ProjectActions from "./ProjectActions.jsx";
import ProjectCardFrame from "./ProjectCardFrame.jsx";
import ProjectMedia from "./ProjectMedia.jsx";
import ProjectTags from "./ProjectTags.jsx";
import TimelineOrbButton from "./TimelineOrbButton.jsx";
import { BRANCH_ENTRANCE, CARD_ENTRANCE, MOBILE_CATEGORY_BADGES, TIMELINE_GEOMETRY } from "./projectsConfig.js";
import { formatProjectMockUrl, formatProjectNumber } from "./projectUtils.js";
import { useTimelineJunction } from "./hooks/useTimelineJunction.js";

const { MOBILE_BRANCH_WIDTH, MOBILE_BRANCH_HEIGHT } = TIMELINE_GEOMETRY;
const mobileEntrance = CARD_ENTRANCE.mobile;
const MOCK_URL_PREFIX = "saipallav.dev/projects/";
const HUD_BACKGROUND = "color-mix(in srgb, var(--bg-surface) 55%, rgb(8 8 10 / 94%))";
const BADGE_BACKGROUND = "color-mix(in srgb, var(--bg-surface) 20%, rgb(10 10 12 / 90%))";
const MOBILE_CATEGORY_ICONS = {
  bolt: (
    <svg className="w-3 h-3 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  ),
  gear: (
    <svg className="w-3 h-3 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
};

const MobileTimelineCard = memo(function MobileTimelineCard({
  project, index, totalProjects, lineProgress, isLinked, timelineRef, layoutObserver, prefersReducedMotion,
}) {
  const { rowRef, orbRef, hasAwakened, hasFocusAwakened, revealOnFocus, scrollYProgress, scrollToRow } = useTimelineJunction({
    variant: "mobile",
    index,
    totalProjects,
    lineProgress,
    isLinked,
    timelineRef,
    layoutObserver,
    prefersReducedMotion,
  });
  const headingId = `project-title-${project.id}`;
  const revealImmediately = isLinked || hasFocusAwakened || prefersReducedMotion;
  const badge = MOBILE_CATEGORY_BADGES[project.category] || MOBILE_CATEGORY_BADGES.fallback;
  const mockUrlSlug = formatProjectMockUrl(project.title).slice(MOCK_URL_PREFIX.length);

  const browserHud = (
    <div className="absolute top-0 left-0 right-0 h-7 border-b border-white/[0.03] flex items-center justify-between px-3 z-20" style={{ backgroundColor: HUD_BACKGROUND }} aria-hidden="true">
      {/* macOS Window dots */}
      <div className="flex items-center gap-1.5" aria-hidden="true">
        <span className="w-2 h-2 rounded-full border border-black/10 shadow-sm" style={{ background: "radial-gradient(circle at 30% 30%, #ff7b72, #ff5f56)" }} />
        <span className="w-2 h-2 rounded-full border border-black/10 shadow-sm" style={{ background: "radial-gradient(circle at 30% 30%, #ffde6a, #ffbd2e)" }} />
        <span className="w-2 h-2 rounded-full border border-black/10 shadow-sm" style={{ background: "radial-gradient(circle at 30% 30%, #46e35c, #27c93f)" }} />
      </div>

      {/* Secure URL Bar Capsule */}
      <div className="flex items-center gap-1.5 px-3 py-0.5 rounded border border-white/[0.06] text-white/45 bg-[#070708]/30 text-[8px] font-mono max-w-[60%] truncate">
        <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        {/* Keep the prefix and slug as separate text nodes for cursor text bounds. */}
        <span className="truncate">{MOCK_URL_PREFIX}{mockUrlSlug}</span>
      </div>

      {/* Spacer */}
      <div className="w-8 h-1" aria-hidden="true" />
    </div>
  );

  const featuredBadge = project.featured && (
    <div
      className="absolute top-11 left-3 px-2.5 py-0.5 rounded-md text-[8px] font-mono tracking-[0.12em] uppercase flex items-center gap-1.5 z-20 border border-[var(--accent)]/30"
      style={{
        backgroundColor: BADGE_BACKGROUND,
        color: "var(--accent)",
      }}
    >
      <span className="relative flex h-1.5 w-1.5">
        {!prefersReducedMotion && <span className="projects-featured-ping animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75"></span>}
        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[var(--accent)]"></span>
      </span>
      Featured
    </div>
  );

  return (
    <article
      ref={rowRef}
      id={project.anchor}
      tabIndex={-1}
      aria-labelledby={headingId}
      data-project-id={project.id}
      data-project-awake={hasAwakened || undefined}
      onFocusCapture={revealOnFocus}
      className={`relative pl-10 group/item${isLinked ? " scroll-mt-24" : ""}`}
    >
      <TimelineOrbButton
        orbRef={orbRef}
        title={project.title}
        variant="mobile"
        hasAwakened={hasAwakened}
        scrollYProgress={scrollYProgress}
        prefersReducedMotion={prefersReducedMotion}
        onClick={scrollToRow}
      />

      {/* Branch connector with viewport entrance animation */}
      <motion.div
        className="absolute left-[11px] top-1/2 -translate-y-1/2 pointer-events-none z-10 projects-branch-reveal"
        style={{
          width: `${MOBILE_BRANCH_WIDTH}px`,
          height: `${MOBILE_BRANCH_HEIGHT}px`,
          originX: 0,
        }}
        initial={prefersReducedMotion ? false : BRANCH_ENTRANCE.hidden}
        animate={hasAwakened ? BRANCH_ENTRANCE.visible : BRANCH_ENTRANCE.hidden}
        transition={hasAwakened && !prefersReducedMotion ? BRANCH_ENTRANCE.transition : BRANCH_ENTRANCE.resetTransition}
        aria-hidden="true"
      >
        <svg
          style={{ width: `${MOBILE_BRANCH_WIDTH}px`, height: `${MOBILE_BRANCH_HEIGHT}px`, overflow: "visible", display: "block" }}
          viewBox={`0 0 ${MOBILE_BRANCH_WIDTH} ${MOBILE_BRANCH_HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <line
            x1="0"
            y1="2"
            x2={MOBILE_BRANCH_WIDTH}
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
        className="relative projects-card-reveal"
        data-focus-awakened={hasFocusAwakened || undefined}
        initial={revealImmediately ? CARD_ENTRANCE.linked.initial : mobileEntrance.hidden}
        animate={hasAwakened ? mobileEntrance.visible : mobileEntrance.hidden}
        transition={revealImmediately ? CARD_ENTRANCE.linked.transition : hasAwakened ? mobileEntrance.transition : CARD_ENTRANCE.resetTransition}
      >
        <ProjectCardFrame variant="mobile" side="right">
          {/* Category badge */}
          <div
            className="absolute top-11 right-3 z-20 flex items-center gap-1 px-2 py-0.5 rounded-md border"
            style={{
              backgroundColor: BADGE_BACKGROUND,
              borderColor: 'rgba(255, 255, 255, 0.08)',
            }}
          >
            {badge.icon && MOBILE_CATEGORY_ICONS[badge.icon]}
            <span className="font-mono text-[8px] tracking-[0.12em] uppercase text-white/60">
              {badge.label}
            </span>
          </div>

          <ProjectMedia
            variant="mobile"
            image={project.image}
            title={project.title}
            overlay={{ beforeImage: browserHud, afterImage: featuredBadge }}
          />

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
              PROJECT {formatProjectNumber(index)} — {project.date}
            </span>
            <h3
              id={headingId}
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

            <ProjectTags tags={project.tags} variant="mobile" />

            {/* Divider */}
            <div
              className="h-[1px] w-full mb-4"
              style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.08) 15%, rgba(255, 255, 255, 0.08) 85%, transparent 100%)' }}
            />

            <ProjectActions github={project.github} live={project.live} title={project.title} variant="mobile" />
          </div>
        </ProjectCardFrame>
      </motion.div>
    </article>
  );
});

export default MobileTimelineCard;
