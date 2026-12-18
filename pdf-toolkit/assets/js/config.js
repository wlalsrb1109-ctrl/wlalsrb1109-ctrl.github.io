/*!
 * config.js — the only file to edit when ads, contact details or the Pro plan change.
 */
window.SITE_CONFIG = {
  siteName: 'PDF Studio',
  baseUrl: 'https://wlalsrb1109-ctrl.github.io/pdf-toolkit',

  /* Google AdSense publisher. Ad unit IDs stay empty until the units exist in
     AdSense; while a slot ID is empty the slot is hidden (no empty boxes). */
  adsenseClient: 'ca-pub-2460413037129320',
  adSlots: {
    top: '',
    bottom: '',
    sidebar: ''
  },

  /* No personal email is published: support runs through the public repo. */
  repoUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io',
  contactUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io/issues/new',

  /* PDF Studio Pro — Polar (polar.sh) licence keys and checkout.
     Every value here is public on purpose: the licence check calls Polar's
     unauthenticated customer-portal endpoint and never uses an access token.
     While any value is a placeholder or empty, the Pro UI hides itself and the
     free tools keep working (see 04_landing_page_plan.md §5). */
  polar: {
    organizationId: 'c21e2e37-48e3-4d6b-96e9-842bdcbec8ac',
    benefitId: '7f04996a-00be-4cd8-aeae-2d7160213a56',
    checkoutMonthly: 'https://buy.polar.sh/polar_cl_veiLP5Kg0L1RDwzmleKhAAyDGVd3yqTk7QMNg3iNoYz',
    checkoutYearly: 'https://buy.polar.sh/polar_cl_MfQO9xjWqSwkVIWGoUju0LnMKnu02tb4KJIX71q4jcp',
    portalUrl: 'https://polar.sh/nextjobtools/portal',
    apiBase: 'https://api.polar.sh',
    apiVersion: '2026-10',
    activationLimit: 3,
    offlineGraceHours: 72,
    revalidateHours: 24
  }
};
