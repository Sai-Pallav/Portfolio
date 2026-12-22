import { personal } from '@/data/personal'

/**
 * @typedef {object} FooterLink
 * @property {string} key Stable identity shared by both link rows.
 * @property {string} label Visible text.
 * @property {string} platform SocialIcon identifier.
 * @property {string} href Native link destination.
 * @property {boolean} isExternal Whether to open in a new tab.
 * @property {string} accessibleLabel Describes the pill action.
 * @property {string} detail Single-line handle or metadata shown inside the card.
 * @property {'email' | null} specialAction Optional action for the pill row only.
 * @property {boolean} [hasEmail] Whether a real email address is configured.
 */

function extractPathHandle(url, prefix = '@') {
  try {
    const clean = new URL(url).pathname.replace(/^\/+|\/+$/g, '')
    return clean ? `${prefix}${clean}` : url
  } catch {
    return url
  }
}

/** @returns {Readonly<FooterLink>} */
function profile(key, label, detail) {
  return Object.freeze({
    key,
    label,
    platform: key,
    href: personal.socials[key],
    isExternal: true,
    accessibleLabel: `${label} — open profile in new tab`,
    detail: detail ?? extractPathHandle(personal.socials[key]),
    specialAction: null,
  })
}

const hasEmail = Boolean(personal.email?.trim())

/** @type {ReadonlyArray<Readonly<FooterLink>>} */
export const FOOTER_LINKS = Object.freeze([
  profile('github', 'GitHub', '@Sai-Pallav'),
  profile('linkedin', 'LinkedIn', 'in/kota-sai-pallav'),
  profile('leetcode', 'LeetCode', extractPathHandle(personal.socials.leetcode)),
  profile('instagram', 'Instagram'),
  Object.freeze({
    key: 'email',
    label: 'Email',
    platform: 'email',
    href: hasEmail ? `mailto:${personal.email}` : '#contact',
    isExternal: false,
    accessibleLabel: hasEmail ? 'Email — copy email address' : 'Email — reach out via contact section',
    detail: hasEmail ? personal.email : 'Direct message',
    specialAction: 'email',
    hasEmail,
  }),
  Object.freeze({
    key: 'resume',
    label: 'Resume',
    platform: 'resume',
    href: personal.resume,
    isExternal: true,
    accessibleLabel: 'Resume — download PDF',
    detail: 'PDF · Download',
    specialAction: null,
  }),
])

const CONTACT_CARD_KEYS = new Set(['github', 'linkedin', 'leetcode', 'email'])

/** @type {ReadonlyArray<Readonly<FooterLink>>} */
export const CONTACT_CARD_LINKS = Object.freeze(
  FOOTER_LINKS.filter(link => CONTACT_CARD_KEYS.has(link.key)),
)
