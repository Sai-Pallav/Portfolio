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
 * @typedef {'languages_cs' | 'ai_ml' | 'frontend' | 'backend_dbs' | 'tools'} SkillCategoryKey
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
  languages_cs: [
    { name: 'C++ (DSA)',  label: 'C++ (DSA)',  icon: 'cplusplus',  level: 'primary',   years: 2.5, tag: 'DSA, Problem Solving', project: 'Algorithms & Core CS' },
    { name: 'Python',                          icon: 'python',     level: 'primary',   years: 3,   tag: 'AI/ML, Scripting',     project: 'RAG & ML Pipelines' },
    { name: 'DBMS',       label: 'DBMS',       icon: 'dbms',       level: 'primary',   years: 2,   tag: 'SQL, Schema Design',   project: 'Relational Data Modeling' },
    { name: 'Networking', label: 'Networking', icon: 'networking', level: 'secondary', years: 1.5, tag: 'HTTP, TCP/IP',         project: 'Client-Server Systems' },
  ],
  ai_ml: [
    { name: 'Scikit-learn',                      icon: 'scikitlearn', level: 'primary',   years: 2, tag: 'ML Models, Pipelines', project: 'Fraud & News Classification' },
    { name: 'Pandas',                            icon: 'pandas',      level: 'primary',   years: 2, tag: 'Data Wrangling',       project: 'Credit Card Fraud Detection' },
    { name: 'NumPy',                             icon: 'numpy',       level: 'primary',   years: 2, tag: 'Numerical Computing',  project: 'Feature Engineering' },
    { name: 'XGBoost',      label: 'XGBoost',    icon: 'xgboost',     level: 'primary',   years: 1, tag: 'Gradient Boosting',    project: 'Credit Card Fraud Detection' },
    { name: 'RAG / FAISS',  label: 'RAG / FAISS', icon: 'rag-faiss',  level: 'primary',   years: 1, tag: 'Vector Search, LLMs',  project: 'Enterprise Knowledge Assistant' },
    { name: 'Azure AI',     label: 'Azure AI',   icon: 'azure',       level: 'secondary', years: 1, tag: 'Cloud AI, Certified',  project: 'Microsoft AI Fundamentals' },
  ],
  frontend: [
    { name: 'React',        icon: 'react',       level: 'primary', years: 2,   tag: 'SPA, UI Systems',     project: 'ERP Dashboards & Ride-Sharing' },
    { name: 'JavaScript',   icon: 'javascript',  level: 'primary', years: 2.5, tag: 'ES6+, Interactivity', project: 'Full-Stack Web Apps' },
    { name: 'Tailwind CSS', icon: 'tailwindcss', level: 'primary', years: 1.5, tag: 'Responsive Styling',  project: 'Portfolio & Dashboards' },
    { name: 'HTML5',        icon: 'html5',       level: 'primary', years: 3,   tag: 'Semantic Markup',     project: 'Accessible Web Layouts' },
    { name: 'CSS3',         icon: 'css3',        level: 'primary', years: 3,   tag: 'Layouts, Animations', project: 'Responsive Design Systems' },
  ],
  backend_dbs: [
    { name: 'Node.js',                     icon: 'nodejs',    level: 'primary', years: 2,   tag: 'Backend Runtime',  project: 'Ride-Sharing Platform' },
    { name: 'Express',                     icon: 'express',   level: 'primary', years: 2,   tag: 'REST Server',      project: 'API & Routing Layer' },
    { name: 'Flask',                       icon: 'flask',     level: 'primary', years: 1.5, tag: 'Python APIs',      project: 'RAG Knowledge Assistant' },
    { name: 'MongoDB',                     icon: 'mongodb',   level: 'primary', years: 1.5, tag: 'NoSQL Database',   project: 'Document Data Storage' },
    { name: 'MySQL',                       icon: 'mysql',     level: 'primary', years: 2,   tag: 'Relational SQL',   project: 'Ride-Sharing Platform' },
    { name: 'REST APIs', label: 'REST APIs', icon: 'rest-apis', level: 'primary', years: 2, tag: 'API Integration',  project: 'SFCollab & Ride-Sharing' },
  ],
  tools: [
    { name: 'Git',     icon: 'git',     level: 'primary', years: 2.5, tag: 'Version Control',  project: 'Collaborative Workflows' },
    { name: 'GitHub',  icon: 'github',  level: 'primary', years: 2.5, tag: 'Code Hosting, PRs', project: 'Team & Personal Repos' },
    { name: 'Postman', icon: 'postman', level: 'primary', years: 2,   tag: 'API Testing',      project: 'Endpoint Debugging' },
  ],
};

/**
 * Display labels for each skill category in the grid view.
 * @type {Record<SkillCategoryKey, string>}
 */
export const SKILL_CATEGORY_LABELS = {
  languages_cs: 'Languages & CS',
  ai_ml: 'AI & ML',
  frontend: 'Frontend',
  backend_dbs: 'Backend & DBs',
  tools: 'Tools',
};

/**
 * Fixed 5-column marquee grouping and pill header labels (left -> right).
 * @type {MarqueeColumnConfig[]}
 */
export const SKILL_MARQUEE_COLUMNS = [
  { id: 'languages_cs', title: 'Languages & CS', items: skills.languages_cs },
  { id: 'ai_ml', title: 'AI & ML', items: skills.ai_ml },
  { id: 'frontend', title: 'Frontend', items: skills.frontend },
  { id: 'backend_dbs', title: 'Backend & DBs', items: skills.backend_dbs },
  { id: 'tools', title: 'Tools', items: skills.tools },
];
