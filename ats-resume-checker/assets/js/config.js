/*!
 * config.js — the only file to edit when ads or the paid kit change.
 */
window.SITE_CONFIG = {
  siteName: 'Resume Lens',
  baseUrl: 'https://wlalsrb1109-ctrl.github.io/ats-resume-checker',

  /* Google AdSense publisher. Ad unit IDs stay empty until the units exist in
     AdSense; while a slot ID is empty the slot is hidden (no empty boxes). */
  adsenseClient: 'ca-pub-2460413037129320',
  adSlots: {
    top: '',
    bottom: '',
    sidebar: ''
  },

  /* The paid kit this tool sells, and where it lives. */
  kitUrl: 'https://wlalsrb.gumroad.com/l/ats-resume-kit',
  kitPrice: '$9',
  kitName: 'ATS Resume Kit',

  /* No personal email is published: support runs through the public repo. */
  repoUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io',
  contactUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io/issues/new'
};
