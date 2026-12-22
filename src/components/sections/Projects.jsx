import { useEffect, useMemo, useRef, memo } from "react";
import ProjectBackground from "./projects/ProjectBackground";
import ProjectsErrorBoundary from "./projects/ProjectsErrorBoundary";
import { PROJECT_CATEGORIES, TIMELINE_OBSERVER_ROOT_MARGIN } from "./projects/projectsConfig";
import { useProjectsViewport } from "./projects/hooks/useProjectsViewport";
import { useProjectSelection } from "./projects/hooks/useProjectSelection";
import { useTimelineSpine, useTimelineSpineDraw } from "./projects/hooks/useTimelineSpine";
import { useProjectsReducedMotion } from "./projects/hooks/useProjectsReducedMotion";
import { useProjectsScrollRefresh } from "./projects/hooks/useProjectsScrollRefresh";
import { useTimelineLayoutObserver } from "./projects/hooks/useTimelineLayoutObserver";
import ProjectsHeader from "./projects/ProjectsHeader";
import ProjectsFilter from "./projects/ProjectsFilter";
import ProjectsTimeline from "./projects/ProjectsTimeline";
import ProjectsGithubCTA from "./projects/ProjectsGithubCTA";
import "./projects/projects.css";

const Projects = memo(function Projects({ sectionRef }) {
  const isMobile = useProjectsViewport();
  const prefersReducedMotion = useProjectsReducedMotion();
  const { timelineRef, timelineInView, lineProgress, mobileLineProgress, lineClipPath, mobileLineClipPath } = useTimelineSpine(prefersReducedMotion);
  const layoutObserver = useTimelineLayoutObserver(timelineRef);
  const { activeCategory, pillCategory, linkedProject, filteredProjects, pillIndex, selectCategory, spineReplayKey } = useProjectSelection();
  useTimelineSpineDraw({ spineReplayKey, isMobile, prefersReducedMotion, timelineInView, lineProgress, mobileLineProgress });
  const onApproachChange = useProjectsScrollRefresh({ activeCategory, isMobile, layoutObserver });
  const backgroundObserver = useMemo(() => ({ ...layoutObserver, onApproachChange }), [layoutObserver, onApproachChange]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
      section.classList.toggle("projects-motion-active", Boolean(entries.at(-1)?.isIntersecting));
    }, { rootMargin: TIMELINE_OBSERVER_ROOT_MARGIN });

    if (observer) observer.observe(section);
    else section.classList.add("projects-motion-active");

    return () => {
      observer?.disconnect();
      section.classList.remove("projects-motion-active");
    };
  }, [sectionRef]);

  return (
    <>
      {/* ─── Background Layers ─── */}
      <ProjectBackground activeCategory={activeCategory} isMobile={isMobile} sectionRef={sectionRef} timelineRef={timelineRef} layoutObserver={backgroundObserver} prefersReducedMotion={prefersReducedMotion} />

      <ProjectsHeader />
      <ProjectsFilter
        categories={PROJECT_CATEGORIES}
        activeCategory={activeCategory}
        pillCategory={pillCategory}
        pillIndex={pillIndex}
        onSelectCategory={selectCategory}
      />
      <ProjectsTimeline
        containerRef={timelineRef}
        layoutObserver={layoutObserver}
        filteredProjects={filteredProjects}
        activeCategory={activeCategory}
        linkedProject={linkedProject}
        isMobile={isMobile}
        lineProgress={lineProgress}
        mobileLineProgress={mobileLineProgress}
        lineClipPath={lineClipPath}
        mobileLineClipPath={mobileLineClipPath}
        prefersReducedMotion={prefersReducedMotion}
      />

      <div
        aria-hidden="true"
        className="absolute top-0 left-0 right-0 h-24 md:h-28 pointer-events-none z-50 bg-gradient-to-b from-[var(--bg)] to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-24 md:h-28 pointer-events-none z-50 bg-gradient-to-t from-[var(--bg)] to-transparent"
      />

      <ProjectsGithubCTA />
    </>
  );
});

const ProjectsWithErrorBoundary = memo(function ProjectsWithErrorBoundary() {
  const sectionRef = useRef(null);

  return (
    <ProjectsErrorBoundary sectionRef={sectionRef}>
      <Projects sectionRef={sectionRef} />
    </ProjectsErrorBoundary>
  );
});

export default ProjectsWithErrorBoundary;
