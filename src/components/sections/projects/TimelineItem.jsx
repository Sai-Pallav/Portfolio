import { memo } from "react";
import { motion } from "framer-motion";
import TimelineOrbButton from "./TimelineOrbButton.jsx";
import BranchConnector from "./BranchConnector";
import TimelineProjectCard from "./TimelineProjectCard";
import { BRANCH_ENTRANCE, BRANCH_WIDTH, CARD_ENTRANCE, TIMELINE_GEOMETRY } from "./projectsConfig.js";
import { useTimelineJunction } from "./hooks/useTimelineJunction.js";

const { OUTER_GUTTER } = TIMELINE_GEOMETRY;
const desktopEntrance = CARD_ENTRANCE.desktop;

const TimelineItem = memo(function TimelineItem({
  project,
  index,
  isLeft,
  topOffset,
  totalProjects,
  lineProgress,
  isLinked,
  timelineRef,
  layoutObserver,
  prefersReducedMotion,
}) {
  const { rowRef, orbRef, desktopPositionRef, hasAwakened, hasFocusAwakened, revealOnFocus, scrollYProgress, scrollToRow } = useTimelineJunction({
    variant: "desktop",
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

  return (
    <div
      ref={desktopPositionRef}
      className="absolute left-0 right-0 pointer-events-none"
      style={{ top: `${topOffset}px` }}
    >
      <article
        ref={rowRef}
        id={project.anchor}
        tabIndex={-1}
        aria-labelledby={headingId}
        data-project-id={project.id}
        data-project-awake={hasAwakened || undefined}
        onFocusCapture={revealOnFocus}
        className={`relative pointer-events-auto group/item${isLinked ? " scroll-mt-24" : ""}`}
        style={{
          marginLeft: isLeft ? OUTER_GUTTER : `calc(50% + ${BRANCH_WIDTH}px)`,
          width: `calc(50% - ${BRANCH_WIDTH}px - ${OUTER_GUTTER})`,
        }}
      >
        <TimelineOrbButton
          orbRef={orbRef}
          title={project.title}
          variant="desktop"
          side={isLeft ? "left" : "right"}
          hasAwakened={hasAwakened}
          scrollYProgress={scrollYProgress}
          prefersReducedMotion={prefersReducedMotion}
          onClick={scrollToRow}
        />

        {/* Branch with viewport entrance animation */}
        <motion.div
          className="absolute top-1/2 -translate-y-1/2 pointer-events-none z-10 projects-branch-reveal"
          style={{
            ...(isLeft
              ? { right: `calc(-1 * ${BRANCH_WIDTH}px)` }
              : { left: `calc(-1 * ${BRANCH_WIDTH}px)` }),
            transformOrigin: isLeft ? "right center" : "left center",
            originX: isLeft ? 1 : 0,
          }}
          initial={prefersReducedMotion ? false : BRANCH_ENTRANCE.hidden}
          animate={hasAwakened ? BRANCH_ENTRANCE.visible : BRANCH_ENTRANCE.hidden}
          transition={hasAwakened && !prefersReducedMotion ? BRANCH_ENTRANCE.transition : BRANCH_ENTRANCE.resetTransition}
          aria-hidden="true"
        >
          <BranchConnector isLeft={isLeft} />
        </motion.div>

        {/* Card with viewport entrance animation */}
        <motion.div
          className="relative z-20 projects-card-reveal"
          data-focus-awakened={hasFocusAwakened || undefined}
          initial={revealImmediately ? CARD_ENTRANCE.linked.initial : desktopEntrance.hidden}
          animate={hasAwakened ? desktopEntrance.visible : desktopEntrance.hidden}
          transition={revealImmediately ? CARD_ENTRANCE.linked.transition : hasAwakened ? desktopEntrance.transition : CARD_ENTRANCE.resetTransition}
        >
          <TimelineProjectCard
            project={project}
            index={index}
            isLeft={isLeft}
            headingId={headingId}
          />
        </motion.div>
      </article>
    </div>
  );
});

export default TimelineItem;
