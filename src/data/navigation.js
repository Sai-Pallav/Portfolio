/**
 * @typedef {'hero'|'about'|'skills'|'projects'|'experience'|'contact'} SectionId
 * @typedef {Object} NavigationItem
 * @property {SectionId} id
 * @property {string} label
 * @property {string} href
 */

/**
 * @param {SectionId} id
 * @param {string} label
 * @returns {Readonly<NavigationItem>}
 */
function navigationItem(id, label) {
  return Object.freeze({ id, label, href: '#' + id })
}

export const NAV_ITEMS = Object.freeze([
  navigationItem('hero', 'Home'),
  navigationItem('about', 'About'),
  navigationItem('skills', 'Skills'),
  navigationItem('projects', 'Projects'),
  navigationItem('experience', 'Experience'),
  navigationItem('contact', 'Contact'),
])

export const SECTION_IDS = Object.freeze(NAV_ITEMS.map(({ id }) => id))
export const CONTACT_PREVIEW_SECTION_IDS = Object.freeze(['contact'])

/** @type {ReadonlySet<string>} */
export const SECTION_ID_SET = new Set(SECTION_IDS)
