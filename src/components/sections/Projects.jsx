import { useRef, useEffect, useState, useMemo, memo } from "react";
import { motion, useReducedMotion, useMotionValue, useTransform, animate, useInView } from "framer-motion";
import { projects } from "@/data/projects";
import { personal } from "@/data/personal.jsx";
import SocialIcon from "@/components/ui/SocialIcon";
import MobileTimelineCard from "./projects/MobileTimelineCard";
import TimelineItem from "./projects/TimelineItem";
import ProjectBackground from "./projects/ProjectBackground";
import ProjectsErrorBoundary from "./projects/ProjectsErrorBoundary";
import {
  TIMELINE_ANIM,
  getTimelineHeight,
} from "./projects/timelineAnimation";

const { HEADER_SPACING, ITEM_GAP } = TIMELINE_ANIM;

/* ─────────────────────────────────────────────────────────────────
   MAIN PROJECTS SECTION
───────────────────────────────────────────────────────────────── */
const CATEGORIES = [
  { id: "all", label: "All Work" },
  { id: "fullstack", label: "Full Stack" },
  { id: "systems", label: "Systems" },
];

function getLinkedProject() {
  const anchor = window.location.hash.slice(1);
  return projects.find((project) => project.anchor === anchor);
}

const Projects = memo(function Projects() {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const prefersReducedMotion = useReducedMotion();
  const timelineInView = useInView(containerRef, { once: true, margin: "-60px 0px" });

  const [activeCategory, setActiveCategory] = useState("all");
  const [pillCategory, setPillCategory] = useState("all");
  const [linkedProject, setLinkedProject] = useState(getLinkedProject);
  const categoryFrameRef = useRef(0);

  const lineProgress = useMotionValue(0);
  const mobileLineProgress = useMotionValue(0);
  const lineClipPath = useTransform(lineProgress, (p) => `inset(0 0 ${Math.max(0, (1 - p) * 100)}% 0)`);
  const mobileLineClipPath = useTransform(mobileLineProgress, (p) => `inset(0 0 ${Math.max(0, (1 - p) * 100)}% 0)`);

  useEffect(() => {
    function followProjectLink() {
      const project = getLinkedProject();
      setLinkedProject(project);
      if (project) {
        if (!prefersReducedMotion) {
          lineProgress.set(0);
          mobileLineProgress.set(0);
        }
        setPillCategory((current) => current === "all" ? current : project.category);
        setActiveCategory((current) => current === "all" ? current : project.category);
      }
    }

    window.addEventListener("hashchange", followProjectLink);
    return () => window.removeEventListener("hashchange", followProjectLink);
  }, [lineProgress, mobileLineProgress, prefersReducedMotion]);

  useEffect(() => {
    if (!linkedProject) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(linkedProject.anchor);
      if (!target) return;
      if (window.lenis) window.lenis.scrollTo(target, { immediate: true, force: true });
      else target.scrollIntoView({ block: "start", behavior: "instant" });
      target.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [linkedProject]);

  useEffect(() => {
    return () => {
      if (categoryFrameRef.current) window.cancelAnimationFrame(categoryFrameRef.current);
    };
  }, []);

  function selectCategory(category) {
    if (category === pillCategory) return;
    setPillCategory(category);
    if (categoryFrameRef.current) window.cancelAnimationFrame(categoryFrameRef.current);
    categoryFrameRef.current = window.requestAnimationFrame(() => {
      categoryFrameRef.current = window.requestAnimationFrame(() => {
        categoryFrameRef.current = 0;
        if (!prefersReducedMotion) {
          lineProgress.set(0);
          mobileLineProgress.set(0);
        }
        if (linkedProject && category !== "all" && category !== linkedProject.category) {
          window.history.replaceState(window.history.state, "", "#projects");
          setLinkedProject(undefined);
        }
        setActiveCategory(category);
      });
    });
  }

  const filteredProjects = useMemo(() => {
    if (activeCategory === "all") return projects;
    return projects.filter((p) => p.category === activeCategory);
  }, [activeCategory]);

  useEffect(() => {
    if (prefersReducedMotion) {
      lineProgress.set(1);
      return;
    }
    if (isMobile) return;
    if (timelineInView) {
      lineProgress.set(0);
      const controls = animate(lineProgress, 1, {
        duration: 1.5,
        delay: 0.25,
        ease: "easeInOut",
      });
      return () => controls.stop();
    } else {
      lineProgress.set(0);
    }
  }, [timelineInView, lineProgress, prefersReducedMotion, activeCategory, isMobile]);

  useEffect(() => {
    if (prefersReducedMotion) {
      mobileLineProgress.set(1);
      return;
    }
    if (!isMobile) return;
    if (timelineInView) {
      mobileLineProgress.set(0);
      const controls = animate(mobileLineProgress, 1, {
        duration: 1.2,
        delay: 0.25,
        ease: "easeInOut",
      });
      return () => controls.stop();
    } else {
      mobileLineProgress.set(0);
    }
  }, [timelineInView, mobileLineProgress, prefersReducedMotion, activeCategory, isMobile]);


  useEffect(() => {
    let resizeTimer;
    const check = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        setIsMobile(window.innerWidth < 768);
      }, 150);
    };
    check();
    window.addEventListener("resize", check);
    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", check);
    };
  }, []);

  const activeTabIndex = Math.max(
    0,
    CATEGORIES.findIndex((cat) => cat.id === pillCategory)
  );
  const timelineHeight = getTimelineHeight(filteredProjects.length);

  return (
    <section
      id="projects"
      ref={sectionRef}
      className="relative overflow-hidden bg-transparent"
      aria-labelledby="projects-heading"
    >
      {/* ─── Background Layers ─── */}
      <ProjectBackground activeCategory={activeCategory} />

      {/* ─── Section Header ─── */}
      <div className="max-w-7xl mx-auto px-6 pt-24 md:pt-28 text-center animate-fade-in">

        <h2
          id="projects-heading"
          className="font-heading text-5xl md:text-6xl lg:text-7xl font-bold mb-5 md:mb-6 tracking-tight"
        >
          <span className="bg-gradient-to-r from-primary via-accent to-accent-hover bg-clip-text text-transparent">
            Projects
          </span>
          <br />
          <span className="bg-gradient-to-r from-accent-hover via-accent to-primary bg-clip-text text-transparent">
            Timeline
          </span>
        </h2>
        <p
          className="text-base md:text-lg max-w-xl mx-auto leading-relaxed opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          A cinematic journey through innovative solutions and technical
          challenges
        </p>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex justify-center items-center mt-8 md:mt-10 mb-6 md:mb-8 animate-fade-in">
        <div
          className="inline-flex items-center bg-[var(--bg-surface)]/60 border border-white/[0.06] p-1 rounded-full backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.02),0_12px_40px_rgba(0,0,0,0.5)]"
        >
          <div className="relative grid grid-cols-3 items-center">
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-1/3 bg-[#FAFAFA] rounded-full z-0 pointer-events-none shadow-[0_4px_12px_rgba(0,0,0,0.25)] transition-transform duration-[560ms] ease-[cubic-bezier(0.25,1,0.35,1)] motion-reduce:transition-none will-change-transform"
              style={{
                transform: `translate3d(${activeTabIndex * 100}%, 0, 0)`,
              }}
            />
            {CATEGORIES.map((cat) => {
              const isActive = pillCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => selectCategory(cat.id)}
                  className="relative z-10 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-center whitespace-nowrap transition-colors duration-[480ms] ease-[cubic-bezier(0.25,1,0.35,1)] rounded-full cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-1 focus-visible:ring-offset-black"
                  style={{
                    color: isActive ? "var(--bg)" : "var(--text-secondary)",
                  }}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── Timeline Container ─── */}
      <div id="projects-timeline" className="relative max-w-7xl mx-auto px-6" ref={containerRef}>
        {isMobile ? (
          /* ─── Mobile: Single column with left spine ─── */
          <div className="relative">
            {/* Mobile spine track & energy beam */}
            <div className="absolute left-[10px] top-0 bottom-0 w-[2px] z-0 overflow-hidden pointer-events-none">
              <motion.div
                className="w-full h-full"
                style={{
                  background:
                    "linear-gradient(to bottom, var(--accent) 0%, var(--accent-hover) 50%, var(--accent) calc(100% - 80px), transparent 100%)",
                  opacity: 0.85,
                  clipPath: mobileLineClipPath,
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
                  lineProgress={mobileLineProgress}
                />
              ))}
            </div>
          </div>
        ) : (
          /* ─── Desktop: Alternating branching timeline ─── */
          <div
            className="relative"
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
                />
              );
            })}
          </div>
        )}
      </div>

      {/* ─── Section Edge Transitions ─── */}
      <div
        className="absolute top-0 left-0 right-0 h-24 md:h-28 pointer-events-none z-50 bg-gradient-to-b from-[var(--bg)] to-transparent"
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-24 md:h-28 pointer-events-none z-50 bg-gradient-to-t from-[var(--bg)] to-transparent"
      />

      {/* ─── GitHub CTA ─── */}
      <div className="max-w-3xl mx-auto px-6 pt-16 pb-24 md:pt-20 md:pb-28 text-center">
        <div
          className="relative rounded-2xl border p-8 md:p-12 overflow-hidden group/cta transition-all duration-500 hover:border-white/15"
          style={{
            background:
              "linear-gradient(135deg, rgba(15, 15, 18, 0.6) 0%, rgba(10, 10, 12, 0.35) 100%)",
            borderColor: "rgba(255,255,255,0.06)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
          }}
        >
          {/* Ambient background glow inside card */}
          <div
            className="absolute inset-0 pointer-events-none opacity-0 group-hover/cta:opacity-100 transition-opacity duration-700 z-0"
            style={{
              background: "radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--accent) 7%, transparent) 0%, transparent 65%)",
            }}
          />

          {/* Icon Wrapper */}
          <div className="relative w-20 h-20 mx-auto mb-6 flex items-center justify-center rounded-2xl border border-white/[0.04] bg-white/[0.01] transition-all duration-500 group-hover/cta:border-[var(--accent)]/30 group-hover/cta:bg-[var(--accent-dim)] group-hover/cta:shadow-[0_0_20px_var(--accent-dim)] z-10">
            <SocialIcon
              platform="github"
              className="w-10 h-10 text-[var(--accent)] transition-transform duration-500 group-hover/cta:scale-110"
            />
          </div>

          <h3
            className="font-heading text-2xl md:text-3xl font-bold mb-3 relative z-10"
            style={{ color: "var(--text-primary)" }}
          >
            More on GitHub
          </h3>
          <p
            className="mb-6 max-w-lg mx-auto text-sm relative z-10 opacity-75"
            style={{ color: "var(--text-secondary)" }}
          >
            Explore additional projects, open-source contributions, and
            experimental work
          </p>
          <a
            href={personal.socials.github}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-sm relative z-10 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-transparent hover:bg-[var(--accent-hover)] hover:-translate-y-0.5 hover:scale-[1.02] shadow-[0_4px_12px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_24px_rgba(0,0,0,0.45),_0_0_15px_var(--accent)]"
            style={{
              background: "var(--accent)",
              color: "var(--accent-contrast)",
            }}
            data-custom-cursor-ignore
            aria-label="Visit GitHub profile to see more projects"
          >
            <SocialIcon platform="github" className="w-4 h-4" aria-hidden="true" />
            Visit GitHub Profile
            <svg
              className="w-4 h-4 transition-transform duration-300 transform group-hover/cta:translate-x-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.5}
                d="M17 8l4 4m0 0l-4 4m4-4H3"
              />
            </svg>
          </a>
        </div>
      </div>
    </section>
  );
});

const ProjectsWithErrorBoundary = memo(function ProjectsWithErrorBoundary() {
  return (
    <ProjectsErrorBoundary>
      <Projects />
    </ProjectsErrorBoundary>
  );
});

export default ProjectsWithErrorBoundary;
