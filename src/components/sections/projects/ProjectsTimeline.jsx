import { memo, useCallback, useLayoutEffect, useRef } from "react";
import { motion } from "framer-motion";
import MobileTimelineCard from "./MobileTimelineCard";
import TimelineItem from "./TimelineItem";
import { TIMELINE_GEOMETRY } from "./projectsConfig";
import { getTimelineHeight } from "./projectUtils";

const { HEADER_SPACING, ITEM_GAP } = TIMELINE_GEOMETRY;

function MobileProjectsTimeline({ shellRef, containerRef, layoutObserver, filteredProjects, activeCategory, linkedProject, lineProgress, lineClipPath, prefersReducedMotion }) {
  return (
    <div className="relative" ref={shellRef}>
      {/* Mobile spine track & energy beam */}
      <div className="absolute left-[10px] top-0 bottom-0 w-[2px] z-0 overflow-hidden pointer-events-none">
        <motion.div
          className="w-full h-full"
          style={{
            background:
              "linear-gradient(to bottom, var(--accent) 0%, var(--accent-hover) 50%, var(--accent) calc(100% - 80px), transparent 100%)",
            opacity: 0.85,
            clipPath: lineClipPath,
          }}
          aria-hidden="true"
        />
      </div>

      <div className="space-y-28 py-6">
        {filteredProjects.map((project, i) => (
          <MobileTimelineCard
            key={`${activeCategory}-${project.id}`}
            project={project}
            isLinked={project === linkedProject}
            index={i}
            totalProjects={filteredProjects.length}
            lineProgress={lineProgress}
            timelineRef={containerRef}
            layoutObserver={layoutObserver}
            prefersReducedMotion={prefersReducedMotion}
          />
        ))}
      </div>
    </div>
  );
}

function DesktopProjectsTimeline({ shellRef, containerRef, layoutObserver, filteredProjects, activeCategory, linkedProject, lineProgress, lineClipPath, prefersReducedMotion }) {
  const timelineHeight = getTimelineHeight(filteredProjects.length);

  return (
    <div
      className="relative"
      ref={shellRef}
      style={{ height: `${timelineHeight}px` }}
    >
      {/* Track line — faint full-height guide */}
      <motion.div
        className="absolute left-1/2 top-0 -translate-x-1/2 pointer-events-none z-0"
        style={{
          width: "1px",
          height: `${timelineHeight}px`,
          background:
            "linear-gradient(to bottom, transparent 0px, rgba(255,255,255,0.06) 72px, rgba(255,255,255,0.06) calc(100% - 120px), transparent 100%)",
          clipPath: lineClipPath,
        }}
        aria-hidden="true"
      />

      {/* Main energy beam — draws top to bottom when container enters viewport */}
      <motion.div
        className="absolute left-1/2 top-0 -translate-x-1/2 pointer-events-none z-0"
        style={{
          width: "2px",
          height: `${timelineHeight}px`,
          background:
            "linear-gradient(to bottom, var(--accent) 0%, var(--accent-hover) 50%, var(--accent) calc(100% - 120px), transparent 100%)",
          opacity: 0.9,
          clipPath: lineClipPath,
        }}
        aria-hidden="true"
      />

      {/* Project items */}
      {filteredProjects.map((project, index) => {
        const isLeft = index % 2 === 0;
        const topOffset = HEADER_SPACING + index * ITEM_GAP;

        return (
          <TimelineItem
            key={`${activeCategory}-${project.id}`}
            project={project}
            isLinked={project === linkedProject}
            index={index}
            isLeft={isLeft}
            topOffset={topOffset}
            totalProjects={filteredProjects.length}
            lineProgress={lineProgress}
            timelineRef={containerRef}
            layoutObserver={layoutObserver}
            prefersReducedMotion={prefersReducedMotion}
          />
        );
      })}
    </div>
  );
}

const ProjectsTimeline = memo(function ProjectsTimeline({
  containerRef,
  layoutObserver,
  filteredProjects,
  activeCategory,
  linkedProject,
  isMobile,
  lineProgress,
  mobileLineProgress,
  lineClipPath,
  mobileLineClipPath,
  prefersReducedMotion,
}) {
  const Shell = isMobile ? MobileProjectsTimeline : DesktopProjectsTimeline;
  const pendingFocusId = useRef(null);
  const shellRef = useCallback((shell) => {
    if (!shell) return;
    return () => {
      // The shell ref is detached before React removes the focused article from the DOM.
      const focusedArticle = shell.ownerDocument.activeElement?.closest("article[data-project-id]");
      pendingFocusId.current = focusedArticle && shell.contains(focusedArticle) ? focusedArticle.dataset.projectId : null;
    };
  }, []);

  useLayoutEffect(() => {
    const projectId = pendingFocusId.current;
    pendingFocusId.current = null;
    if (projectId === null) return;

    const document = containerRef.current?.ownerDocument;
    if (document?.activeElement === document?.body) {
      containerRef.current?.querySelector(`article[data-project-id="${projectId}"]`)?.focus({ preventScroll: true });
    }
  }, [isMobile, containerRef]);

  return (
    <div id="projects-timeline" className="relative max-w-7xl mx-auto px-6" ref={containerRef}>
      <div id="projects-timeline-panel" role="tabpanel" aria-labelledby={`projects-tab-${activeCategory}`}>
        <Shell
          shellRef={shellRef}
          containerRef={containerRef}
          layoutObserver={layoutObserver}
          filteredProjects={filteredProjects}
          activeCategory={activeCategory}
          linkedProject={linkedProject}
          lineProgress={isMobile ? mobileLineProgress : lineProgress}
          lineClipPath={isMobile ? mobileLineClipPath : lineClipPath}
          prefersReducedMotion={prefersReducedMotion}
        />
      </div>
    </div>
  );
});

export default ProjectsTimeline;
