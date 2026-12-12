import { memo } from "react";
import ProjectActions from "./ProjectActions.jsx";
import ProjectCardFrame from "./ProjectCardFrame.jsx";
import ProjectMedia from "./ProjectMedia.jsx";
import ProjectTags from "./ProjectTags.jsx";
import { formatProjectNumber, parseProjectMetrics } from "./projectUtils.js";

const TimelineProjectCard = memo(function TimelineProjectCard({ project, index, isLeft, headingId }) {
  return (
    <ProjectCardFrame variant="desktop" side={isLeft ? "left" : "right"}>
      <ProjectMedia variant="desktop" image={project.image} title={project.title} />
      {/* Card content */}
      <div
        className="p-7 relative z-10 -mt-px"
        style={{
          background: `
            radial-gradient(ellipse 90% 70% at 0% 0%, color-mix(in srgb, var(--accent) 8%, transparent) 0%, transparent 65%),
            color-mix(in srgb, var(--bg-surface) 78%, #000)
          `,
        }}
      >
        {/* Project number */}
        <div
          className="text-[10px] font-mono tracking-[0.22em] uppercase mb-2.5 transition-colors duration-300"
          style={{ color: 'rgba(255, 255, 255, 0.4)' }}
        >
          PROJECT {formatProjectNumber(index)}
        </div>

        {/* Title */}
        <h3
          id={headingId}
          className="text-2xl font-bold mb-2 tracking-tight transition-colors duration-300 group-hover/card:text-[var(--accent)]"
          style={{ color: 'rgba(255, 255, 255, 0.95)' }}
        >
          {project.title}
        </h3>

        {/* Metadata row */}
        <div
          className="flex items-center gap-2 mb-4 text-[11px] transition-colors duration-300 font-mono"
          style={{ color: 'rgba(255, 255, 255, 0.45)' }}
        >
          <span>Released</span>
          <span className="opacity-40">·</span>
          <span>{project.date}</span>
          {project.highlights[0] && (
            <>
              <span className="opacity-40">·</span>
              <span className="text-[var(--accent)] font-medium">
                {project.highlights[0]}
              </span>
            </>
          )}
        </div>

        {/* Description */}
        <p
          className="text-[14px] leading-relaxed mb-5"
          style={{ color: 'rgba(255, 255, 255, 0.68)' }}
        >
          {project.description}
        </p>

        {/* Metrics */}
        {project.highlights?.length > 1 && (
          <div className="flex flex-wrap items-center gap-4 mb-5">
            {parseProjectMetrics(project.highlights).map(({ value, label }, index) => (
              <div key={index} className="flex items-baseline gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <span
                  className="text-base font-semibold tracking-tight transition-colors duration-300"
                  style={{ color: 'rgba(255, 255, 255, 0.95)' }}
                >
                  {value}
                </span>
                <span
                  className="text-[11px] transition-colors duration-300"
                  style={{ color: 'rgba(255, 255, 255, 0.45)' }}
                >
                  {label}
                </span>
              </div>
            ))}
          </div>
        )}

        <ProjectTags tags={project.tags} variant="desktop" />

        {/* Divider */}
        <div
          className="h-[1px] w-full mb-5"
          style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.08) 15%, rgba(255, 255, 255, 0.08) 85%, transparent 100%)' }}
        />

        <ProjectActions github={project.github} live={project.live} title={project.title} variant="desktop" />
      </div>
    </ProjectCardFrame>
  );
});

export default TimelineProjectCard;
