import { memo } from "react";

const ProjectsHeader = memo(function ProjectsHeader() {
  return (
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
  );
});

export default ProjectsHeader;
