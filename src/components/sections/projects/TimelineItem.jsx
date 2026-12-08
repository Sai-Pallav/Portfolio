import { useRef, useState, memo } from "react";
import { motion, useScroll, useInView } from "framer-motion";
import TimelineNode from "./TimelineNode";
import BranchConnector from "./BranchConnector";
import TimelineProjectCard from "./TimelineProjectCard";
import {
  BRANCH_WIDTH,
  getDesktopJunctionProgress,
  useTimelineReach,
} from "./timelineAnimation";

const OUTER_GUTTER = "clamp(16px, calc(18vw - 122px), 90px)";

const TimelineItem = memo(function TimelineItem({
  project,
  index,
  isLeft,
  topOffset,
  totalProjects,
  lineProgress,
  isLinked,
}) {
  const itemRef = useRef(null);
  const orbRef = useRef(null);
  const isInView = useInView(itemRef, { once: true, margin: "-100px 0px" });
  const fallbackProgress = getDesktopJunctionProgress(index, totalProjects);
  const timelineReached = useTimelineReach({
    orbRef,
    containerRef: itemRef,
    lineProgress,
    fallbackProgress,
  });

  const hasAwakened = isLinked || (isInView && timelineReached);

  // Track scroll position of this item relative to the viewport
  const { scrollYProgress } = useScroll({
    target: itemRef,
    offset: ["start end", "end start"],
  });

  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      ref={itemRef}
      className="absolute left-0 right-0 pointer-events-none"
      style={{ top: `${topOffset}px` }}
    >
      <div
        id={project.anchor}
        tabIndex={project.anchor ? -1 : undefined}
        aria-label={project.anchor ? project.title : undefined}
        role={project.anchor ? "region" : undefined}
        className={`relative pointer-events-auto group/item${isLinked ? " scroll-mt-24" : ""}`}
        style={{
          marginLeft: isLeft ? OUTER_GUTTER : `calc(50% + ${BRANCH_WIDTH}px)`,
          width: `calc(50% - ${BRANCH_WIDTH}px - ${OUTER_GUTTER})`,
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Symmetrical Date Marker next to spine node (perfectly vertically centered with card center) */}
        <div
          className={`absolute top-1/2 -translate-y-1/2 font-mono text-[10px] md:text-xs tracking-[0.25em] uppercase select-none transition-all duration-300 ease-out z-10 text-[var(--text-secondary)] opacity-0 pointer-events-none ${isLeft ? "text-left" : "text-right"
            }`}
          style={{
            width: "90px",
            ...(isLeft
              ? { left: `calc(100% + ${BRANCH_WIDTH}px + 28px)` }
              : { right: `calc(100% + ${BRANCH_WIDTH}px + 28px)` }),
          }}
          aria-hidden="true"
        >
          {project.date}
        </div>

        {/* Clickable Orb Smooth-Scroll Navigation Point */}
        <button
          ref={orbRef}
          onClick={() => {
            itemRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          tabIndex={hasAwakened ? 0 : -1}
          className={`absolute top-1/2 z-30 -translate-y-1/2 -translate-x-1/2 flex items-center justify-center rounded-full transition-transform focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-black ${
            hasAwakened
              ? "pointer-events-auto cursor-pointer active:scale-95"
              : "pointer-events-none"
          }`}
          style={{
            ...(isLeft
              ? { left: `calc(100% + ${BRANCH_WIDTH}px)` }
              : { left: `-${BRANCH_WIDTH}px` }),
          }}
          aria-label={`Scroll to ${project.title}`}
        >
          <TimelineNode scrollYProgress={scrollYProgress} hasAwakened={hasAwakened} isHovered={isHovered} />
        </button>

        {/* Branch with viewport entrance animation */}
        <motion.div
          className="absolute top-1/2 -translate-y-1/2 pointer-events-none z-10"
          style={{
            ...(isLeft
              ? { right: `calc(-1 * ${BRANCH_WIDTH}px)` }
              : { left: `calc(-1 * ${BRANCH_WIDTH}px)` }),
            transformOrigin: isLeft ? "right center" : "left center",
            originX: isLeft ? 1 : 0,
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
          <BranchConnector isLeft={isLeft} isHovered={isHovered} />
        </motion.div>

        {/* Card with viewport entrance animation */}
        <motion.div
          className="relative z-20"
          initial={isLinked ? false : { opacity: 0, y: 30, scale: 0.96 }}
          animate={hasAwakened ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 30, scale: 0.96 }}
          transition={isLinked ? { duration: 0 } : {
            duration: hasAwakened ? 0.6 : 0,
            delay: hasAwakened ? 0.9 : 0,
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          <TimelineProjectCard
            project={project}
            index={index}
            isLeft={isLeft}
            isHovered={isHovered}
          />
        </motion.div>
      </div>
    </div>
  );
});

export default TimelineItem;
