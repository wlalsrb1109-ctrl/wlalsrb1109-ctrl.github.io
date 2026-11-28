/*!
 * config.js — the only file you edit to switch on monetization.
 * Everything is optional; the tools work with these empty.
 */
window.WEBTOOL_CONFIG = {
  siteName: 'Contract & NDA Kit',

  /* Your live URL (used for canonical + sitemap checks). */
  baseUrl: 'https://wlalsrb1109-ctrl.github.io/freelance-contract-kit',

  /* --- Google AdSense ---------------------------------------------------
     The site is verified under this publisher. Ad unit slots stay empty until
     the units are created in AdSense; while a slot ID is empty no ad container
     is rendered (no empty boxes). */
  adsenseClient: 'ca-pub-2460413037129320',
  adSlots: {
    top: '',
    bottom: '',
    sidebar: ''
  },

  /* --- Pro pack checkout (Gumroad) --------------------------------------
     The Quote & SOW Pro Pack is the paid product this free tool leads to: the
     quote letter, the 12-section SOW, the change order and the playbook. */
  proCheckoutUrl: 'https://wlalsrb.gumroad.com/l/quote-sow-pro-pack',
  proPrice: '$14',

  /* --- Contact ----------------------------------------------------------
     No personal email is published: support runs through the public repo. */
  repoUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io',
  contactUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io/issues/new',

  /* --- Sister sites ------------------------------------------------------ */
  quoteKitUrl: 'https://wlalsrb1109-ctrl.github.io/quote-sow-kit/',
  invoiceKitUrl: 'https://wlalsrb1109-ctrl.github.io/freelance-invoice-kit/',

  /* Defaults for a new document */
  defaultCurrency: 'USD',
  defaultDepositPct: 50,
  defaultPaymentDays: 14
};
