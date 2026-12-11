/**
 * @typedef {'primary' | 'secondary'} SkillLevel
 */

/**
 * @typedef {Object} SkillItem
 * @property {string} name
 * @property {string} [label]
 * @property {string} icon
 * @property {SkillLevel} level
 * @property {number} years
 * @property {string} tag
 * @property {string} project
 */

/**
 * @typedef {'languages' | 'frontend' | 'backend' | 'databases' | 'tools' | 'cs_core'} SkillCategoryKey
 */

/**
 * @typedef {Record<SkillCategoryKey, SkillItem[]>} SkillsData
 */

/**
 * @typedef {Object} MarqueeSkillEntry
 * @property {string} url
 * @property {SkillItem} skill
 */

/**
 * @typedef {Object} MarqueeColumnConfig
 * @property {string} id
 * @property {string} title
 * @property {SkillItem[]} items
 */

/** @type {SkillsData} */
export const skills = {
  languages: [
    { name: 'C++',        icon: 'cplusplus',   level: 'primary',   years: 3, tag: 'DSA, Systems', project: 'Algorithms & Data Structures' },
    { name: 'Python',     icon: 'python',      level: 'primary',   years: 4, tag: 'ML, Scripting, Backend', project: 'Data Analysis Pipeline' },
    { name: 'JavaScript', icon: 'javascript',  level: 'primary',   years: 3, tag: 'Frontend, Logic', project: 'Interactive Dashboards' },
    { name: 'TypeScript', icon: 'typescript',  level: 'primary',   years: 2, tag: 'Frontend, Typed Logic', project: 'SaaS Dashboard' },
    { name: 'Rust',       icon: 'rust',        level: 'secondary', years: 1, tag: 'Systems, Memory Safety', project: 'CLI File Parser' },
  ],
  frontend: [
    { name: 'React',          icon: 'react',          level: 'primary',   years: 2, tag: 'Frontend, SPA', project: 'E-Commerce App' },
    { name: 'Next.js',        icon: 'nextjs',         level: 'primary',   years: 1.5, tag: 'Meta-Framework, SSR', project: 'SaaS Platform' },
    { name: 'Tailwind CSS',   icon: 'tailwindcss',    level: 'primary',   years: 2, tag: 'Styling, Responsive CSS', project: 'Portfolio Website' },
    { name: 'Framer Motion',  icon: 'framer',         level: 'secondary', years: 1.5, tag: 'Animations, Interactive UI', project: 'Portfolio Website' },
  ],
  backend: [
    { name: 'Node.js',   icon: 'nodejs',     level: 'primary',   years: 2, tag: 'Backend, Runtime', project: 'API Server' },
    { name: 'Express',   icon: 'express',    level: 'primary',   years: 2, tag: 'Backend, Framework', project: 'RESTful Endpoints' },
    { name: 'FastAPI',   icon: 'fastapi',    level: 'secondary', years: 1, tag: 'Backend, Python API', project: 'ML Model Microservice' },
  ],
  databases: [
    { name: 'PostgreSQL', icon: 'postgresql', level: 'primary',   years: 2, tag: 'Relational DB, SQL', project: 'Inventory Database' },
    { name: 'MongoDB',    icon: 'mongodb',    level: 'primary',   years: 2, tag: 'NoSQL, Database', project: 'User Authentication' },
    { name: 'Redis',      icon: 'redis',      level: 'secondary', years: 1, tag: 'Caching, In-memory DB', project: 'Session Store' },
  ],
  tools: [
    { name: 'Git',    icon: 'git',    level: 'primary',   years: 4, tag: 'Version Control', project: 'Source Management' },
    { name: 'Docker', icon: 'docker', level: 'primary',   years: 2, tag: 'Containerization', project: 'Deployment Configs' },
    { name: 'Linux',  icon: 'linux',  level: 'primary',   years: 3, tag: 'OS, Bash Scripting', project: 'Server Administration' },
  ],
  cs_core: [
    { name: 'Data Structures & Algorithms', label: 'DSA',           icon: 'cplusplus', level: 'primary', years: 3, tag: 'DSA, Problem Solving', project: 'LeetCode & Hackathons' },
    { name: 'Operating Systems',            label: 'OS',            icon: 'linux',     level: 'primary', years: 2, tag: 'OS Concepts', project: 'Custom Shell' },
    { name: 'Database Management Systems',  label: 'DBMS',          icon: 'postgresql', level: 'primary', years: 2, tag: 'DBMS Concepts', project: 'SQL Query Optimizer' },
    { name: 'Computer Networks',            label: 'Networks',      icon: 'linux',     level: 'secondary', years: 2, tag: 'Networking, TCP/IP', project: 'Packet Sniffer' },
    { name: 'Object-Oriented Design',       label: 'OOD',           icon: 'cplusplus', level: 'primary', years: 3, tag: 'OOP Design Patterns', project: 'Design Patterns Repo' },
    { name: 'System Design',                label: 'System Design', icon: 'cplusplus', level: 'secondary', years: 1.5, tag: 'Scale, Architecture', project: 'Distributed Systems Study' }
  ],
};

/**
 * Display labels for each skill category in the grid view.
 * @type {Record<SkillCategoryKey, string>}
 */
export const SKILL_CATEGORY_LABELS = {
  languages: 'Languages',
  frontend: 'Frontend Dev',
  backend: 'Backend Dev',
  databases: 'Databases',
  tools: 'DevOps & Tools',
  cs_core: 'CS Concepts',
};

/**
 * Fixed 5-column marquee grouping and pill header labels matching 3d-marquee-demo.jsx & 3d-marquee.jsx.
 * @type {MarqueeColumnConfig[]}
 */
export const SKILL_MARQUEE_COLUMNS = [
  { id: 'languages', title: 'Languages', items: skills.languages },
  { id: 'cs_core', title: 'CS Concepts', items: skills.cs_core },
  { id: 'frontend', title: 'Frontend', items: skills.frontend },
  { id: 'backend', title: 'Backend', items: skills.backend },
  { id: 'tools_dbs', title: 'Tools & DBs', items: [...skills.databases, ...skills.tools] },
];
