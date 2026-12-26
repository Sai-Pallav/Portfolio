import { contactEmail, personal } from '@/data/personal'

/**
 * @typedef {Readonly<{
 *   key: string,
 *   platform: string,
 *   url: string,
 *   accessibleLabel: string,
 *   actionType: 'external' | 'copy-email' | 'download',
 *   download?: boolean
 * }>} ContactAction
 */

function profile(platform, label) {
  return Object.freeze({
    key: platform,
    platform,
    url: personal.socials[platform],
    actionType: 'external',
    accessibleLabel: `${label} — open profile in new tab`,
  })
}

/** Each pair follows the ring's A/B anchors. Null leaves an anchor empty. Flattening preserves keyboard order.
 * @type {ReadonlyArray<ReadonlyArray<ContactAction | null>>}
 */
export const CONTACT_RINGS = Object.freeze([
  Object.freeze([profile('github', 'GitHub'), profile('linkedin', 'LinkedIn')]),
  Object.freeze([profile('leetcode', 'LeetCode'), profile('instagram', 'Instagram')]),
  Object.freeze([
    contactEmail && Object.freeze({
      key: 'email',
      platform: 'email',
      url: contactEmail,
      actionType: 'copy-email',
      accessibleLabel: 'Email — copy email address',
    }),
    Object.freeze({
      key: 'resume',
      platform: 'resume',
      url: personal.resume,
      actionType: 'download',
      download: true,
      accessibleLabel: 'Resume — download resume PDF',
    }),
  ]),
])

export const CONTACT_ACTIONS = Object.freeze(CONTACT_RINGS.flat().filter(Boolean))
