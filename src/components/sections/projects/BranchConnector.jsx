import { memo } from "react";
import { BRANCH_WIDTH, TIMELINE_GEOMETRY } from "./projectsConfig.js";

const { DESKTOP_BRANCH_HEIGHT } = TIMELINE_GEOMETRY;

const BranchConnector = memo(function BranchConnector({ isLeft }) {
  return (
    <div className="relative" style={{ width: `${BRANCH_WIDTH}px`, height: `${DESKTOP_BRANCH_HEIGHT}px` }}>
      {/* Flowing Data Signal SVG */}
      <svg
        className="pointer-events-none overflow-visible block"
        style={{
          width: `${BRANCH_WIDTH}px`,
          height: `${DESKTOP_BRANCH_HEIGHT}px`,
        }}
        viewBox={`0 0 ${BRANCH_WIDTH} ${DESKTOP_BRANCH_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {/* Layer 1: Muted Background Guide Line */}
        <line
          x1={isLeft ? BRANCH_WIDTH : 0}
          y1="3"
          x2={isLeft ? 0 : BRANCH_WIDTH}
          y2="3"
          stroke="var(--accent)"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="projects-branch-guide"
        />

        {/* Layer 2: Flowing Data-Signal Overlay */}
        <line
          x1={isLeft ? BRANCH_WIDTH : 0}
          y1="3"
          x2={isLeft ? 0 : BRANCH_WIDTH}
          y2="3"
          stroke="var(--accent)"
          strokeLinecap="round"
          className="projects-branch-signal"
        />

        {/* Layer 3: Connection Endpoint Circle at Card Edge */}
        <circle
          cx={isLeft ? -0.5 : BRANCH_WIDTH + 0.5}
          cy="3"
          fill="var(--accent)"
          className="projects-branch-endpoint"
        />
      </svg>
    </div>
  );
});

export default BranchConnector;
