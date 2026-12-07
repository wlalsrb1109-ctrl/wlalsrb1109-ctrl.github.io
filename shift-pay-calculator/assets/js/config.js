/*!
 * config.js — the only file to edit when ads or the paid kit change.
 */
window.SITE_CONFIG = {
  siteName: 'Shift Pay',
  baseUrl: 'https://wlalsrb1109-ctrl.github.io/shift-pay-calculator',

  /* Google AdSense publisher. Ad unit IDs stay empty until the units exist in
     AdSense; while a slot ID is empty the slot is hidden (no empty boxes). */
  adsenseClient: 'ca-pub-2460413037129320',
  adSlots: {
    top: '',
    bottom: '',
    sidebar: ''
  },

  /* The paid kit this tool sells, and where it lives. */
  kitUrl: 'https://wlalsrb.gumroad.com/l/shift-pay-kit',
  kitPrice: '$9',
  kitName: 'Shift & Overtime Pay Tracker Kit',

  /* No personal email is published: support runs through the public repo. */
  repoUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io',
  contactUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io/issues/new'
};
