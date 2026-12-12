import { personal } from '@/data/personal'

/**
 * @typedef {object} FooterLink
 * @property {string} key Stable identity shared by both link rows.
 * @property {string} label Visible text.
 * @property {string} platform SocialIcon identifier.
 * @property {string} href Native link destination.
 * @property {boolean} isExternal Whether to open in a new tab.
 * @property {string} accessibleLabel Describes the pill action.
 * @property {'email' | null} specialAction Optional action for the pill row only.
 */

/** @returns {Readonly<FooterLink>} */
function profile(key, label) {
  return Object.freeze({
    key,
    label,
    platform: key,
    href: personal.socials[key],
    isExternal: true,
    accessibleLabel: `${label} — open profile in new tab`,
    specialAction: null,
  })
}

/** @type {ReadonlyArray<Readonly<FooterLink>>} */
export const FOOTER_LINKS = Object.freeze([
  profile('github', 'GitHub'),
  profile('linkedin', 'LinkedIn'),
  profile('leetcode', 'LeetCode'),
  profile('instagram', 'Instagram'),
  Object.freeze({
    key: 'email',
    label: 'Email',
    platform: 'email',
    href: `mailto:${personal.email}`,
    isExternal: false,
    accessibleLabel: 'Email — copy address and open mail client',
    specialAction: 'email',
  }),
  Object.freeze({
    key: 'resume',
    label: 'Resume',
    platform: 'resume',
    href: personal.resume,
    isExternal: true,
    accessibleLabel: 'Resume — open PDF in new tab',
    specialAction: null,
  }),
])
