/*!
 * pro.js — checkout wiring for the $14 Pro Freelancer Kit.
 * While config.proCheckoutUrl is empty the buttons explain the launch state
 * instead of sending anyone to a dead link.
 */
(function () {
  'use strict';

  function init() {
    var CFG = window.WEBTOOL_CONFIG || {};
    var note = document.getElementById('checkoutNote');
    var buttons = document.querySelectorAll('[data-checkout]');
    if (!buttons.length) return;

    if (CFG.proCheckoutUrl) {
      buttons.forEach(function (b) {
        b.addEventListener('click', function () {
          // A popup blocked by the browser must not leave the buyer on a dead button.
          var opened = window.open(CFG.proCheckoutUrl, '_blank', 'noopener');
          if (!opened) window.location.href = CFG.proCheckoutUrl;
        });
      });
      return;
    }

    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        if (note) note.hidden = false;
        if (window.QCK && window.QCK.toast) window.QCK.toast('Checkout opens with the launch — the free tools stay free');
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
