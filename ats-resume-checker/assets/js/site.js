/*!
 * site.js — shared page behaviour: nav highlight, year, AdSense slots, toasts.
 * Ads only render when a slot ID exists in config.js, so no empty boxes.
 */
(function () {
  'use strict';

  var CFG = window.SITE_CONFIG || {};

  function markNav() {
    var path = location.pathname.split('/').pop() || 'index.html';
    if (path === '') path = 'index.html';
    var links = document.querySelectorAll('.nav a[href]');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href');
      if (href === path || (path === 'index.html' && href === 'index.html')) {
        links[i].setAttribute('aria-current', 'page');
      }
    }
  }

  function setYear() {
    var els = document.querySelectorAll('[data-year]');
    var year = String(new Date().getFullYear());
    for (var i = 0; i < els.length; i++) els[i].textContent = year;
  }

  function initAds() {
    if (!CFG.adsenseClient) return;
    document.documentElement.setAttribute('data-ads', 'on');
    var slots = document.querySelectorAll('.ad-slot[data-ad-slot]');
    for (var i = 0; i < slots.length; i++) {
      var key = slots[i].getAttribute('data-ad-slot');
      var id = (CFG.adSlots && CFG.adSlots[key]) || '';
      if (!id) { slots[i].style.display = 'none'; continue; }
      var ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.setAttribute('data-ad-client', CFG.adsenseClient);
      ins.setAttribute('data-ad-slot', id);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      slots[i].appendChild(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* blocked */ }
    }
  }

  var toastEl = null;
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  ready(function () {
    markNav();
    setYear();
    initAds();
  });

  window.WEBTOOL = window.WEBTOOL || {};
  window.WEBTOOL.toast = toast;
})();
