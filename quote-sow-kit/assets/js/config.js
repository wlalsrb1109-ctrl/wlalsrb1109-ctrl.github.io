/*!
 * config.js — the only file you edit to switch on monetization.
 * Everything is optional; the tools work with these empty.
 */
window.WEBTOOL_CONFIG = {
  siteName: 'Quote & SOW Kit',

  /* Your live URL (used for canonical + sitemap checks). */
  baseUrl: 'https://wlalsrb1109-ctrl.github.io/quote-sow-kit',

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
     The Quote & SOW Pro Pack is its own $14 product (quote, SOW, change
     order, payment terms). The Pro Freelancer Kit — the invoice side — is a
     separate product, linked from pro.html. The URL is a live product page. */
  proCheckoutUrl: 'https://wlalsrb.gumroad.com/l/quote-sow-pro-pack',
  proPrice: '$14',

  /* --- Contact ----------------------------------------------------------
     No personal email is published: support runs through the public repo. */
  repoUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io',
  contactUrl: 'https://github.com/wlalsrb1109-ctrl/wlalsrb1109-ctrl.github.io/issues/new',

  /* --- Sister site ------------------------------------------------------ */
  invoiceKitUrl: 'https://wlalsrb1109-ctrl.github.io/freelance-invoice-kit/',

  /* Defaults for a new project */
  defaultCurrency: 'USD',
  defaultTaxLabel: 'VAT',
  defaultTaxRate: 0,
  defaultValidDays: 30,
  defaultRevisionRounds: 2,
  defaultPaymentDays: 14
};
