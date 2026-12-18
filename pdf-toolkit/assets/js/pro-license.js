/*!
 * pro-license.js — PDF Studio Pro licence state, Polar licence-key API calls
 * and the 72-hour offline grace window.
 *
 * Runs unchanged in the browser (window.ProLicense) and under Node
 * (pdf-toolkit/tools/test_pro_license.js), so the tested code is the code the
 * page runs.
 *
 * No access token lives here. The licence-key endpoints under
 * /v1/customer-portal/license-keys/ are public and take only the key itself:
 *   POST /activate   { key, organization_id, label }                → 200 { id, … }
 *   POST /validate   { key, organization_id, benefit_id, activation_id } → 200 granted / 404 no access
 *   POST /deactivate { key, organization_id, activation_id }        → 204
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ProLicense = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'pdfstudio.pro.v2';
  var HOUR_MS = 3600 * 1000;

  var STATUS = Object.freeze({
    UNCONFIGURED: 'unconfigured',
    FREE: 'free',
    CHECKING: 'checking',
    PRO: 'pro',
    OFFLINE: 'offline',
    EXPIRED: 'expired',
    ERROR: 'error'
  });

  var MESSAGES = Object.freeze({
    free: 'Pro is not active on this device yet.',
    checking: 'Checking your licence…',
    pro: 'Pro is active on this device.',
    activated: 'Pro unlocked. Thanks for supporting a no-upload PDF tool.',
    expired: 'Your subscription has ended. Pro features are locked. Free tools are unchanged.',
    error: 'Could not reach the licence server. Your free tools still work.',
    notfound: 'We could not find that key. Check for a typo, or copy it again from your receipt email.',
    limit: 'This key is inactive or has reached its 3-device limit. Deactivate a device in the billing portal, then try again.',
    network: 'Could not reach the licence server. Your free tools still work.',
    empty: 'Paste your licence key (it starts with PDFPRO-).',
    signout: 'Pro was turned off on this device. You can activate it again with the same key.',
    unconfigured: 'PDF Studio Pro is not open yet.'
  });

  /* ------------------------------------------------------------------ *
   * Config, keys, device label
   * ------------------------------------------------------------------ */

  function isConfigured(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    var fields = [cfg.organizationId, cfg.benefitId, cfg.checkoutMonthly, cfg.checkoutYearly, cfg.portalUrl, cfg.apiBase];
    for (var i = 0; i < fields.length; i++) {
      var v = fields[i];
      if (!v || typeof v !== 'string' || v.indexOf('__') !== -1) return false;
    }
    return true;
  }

  function normalizeKey(raw) {
    return String(raw == null ? '' : raw).replace(/\s+/g, '').trim().toUpperCase();
  }

  function maskKey(key) {
    var k = String(key || '');
    if (k.length <= 14) return k;
    return k.slice(0, 8) + '…' + k.slice(-4);
  }

  /** "Chrome on Windows" level label from the user agent — no fingerprinting. */
  function deviceLabel(ua) {
    ua = String(ua || '');
    var browser = 'Browser';
    if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/OPR\//.test(ua)) browser = 'Opera';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Chrome\//.test(ua)) browser = 'Chrome';
    else if (/Safari\//.test(ua)) browser = 'Safari';

    var os = 'this device';
    if (/Windows NT/.test(ua)) os = 'Windows';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
    else if (/Mac OS X/.test(ua)) os = 'macOS';
    else if (/CrOS/.test(ua)) os = 'ChromeOS';
    else if (/Linux/.test(ua)) os = 'Linux';

    return browser + ' on ' + os;
  }

  /* ------------------------------------------------------------------ *
   * localStorage (guarded: private mode or blocked storage keeps memory state)
   * ------------------------------------------------------------------ */

  function loadStored(storage) {
    if (!storage) return null;
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.key || !parsed.activationId) return null;
      return {
        key: String(parsed.key),
        activationId: String(parsed.activationId),
        benefitId: parsed.benefitId ? String(parsed.benefitId) : '',
        lastValidatedAt: Number(parsed.lastValidatedAt) || 0,
        lastOk: !!parsed.lastOk,
        deviceLabel: parsed.deviceLabel ? String(parsed.deviceLabel) : ''
      };
    } catch (e) {
      return null;
    }
  }

  function saveStored(storage, state) {
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({
        key: state.key,
        activationId: state.activationId,
        benefitId: state.benefitId,
        lastValidatedAt: state.lastValidatedAt,
        lastOk: state.lastOk,
        deviceLabel: state.deviceLabel
      }));
    } catch (e) { /* storage blocked — state lives in memory only */ }
  }

  function clearStored(storage) {
    if (!storage) return;
    try { storage.removeItem(STORAGE_KEY); } catch (e) {}
  }

  /* ------------------------------------------------------------------ *
   * Grace window
   * ------------------------------------------------------------------ */

  function graceRemainingMs(cfg, stored, now) {
    if (!stored || !stored.lastOk || !stored.lastValidatedAt) return 0;
    var hours = Number(cfg && cfg.offlineGraceHours) || 72;
    var left = stored.lastValidatedAt + hours * HOUR_MS - now;
    return left > 0 ? left : 0;
  }

  function needsRevalidate(cfg, stored, now) {
    if (!stored) return false;
    var hours = Number(cfg && cfg.revalidateHours) || 24;
    return (now - (stored.lastValidatedAt || 0)) >= hours * HOUR_MS;
  }

  /* ------------------------------------------------------------------ *
   * HTTP
   * ------------------------------------------------------------------ */

  async function apiPost(cfg, path, body, fetchImpl) {
    var url = String(cfg.apiBase).replace(/\/+$/, '') + path;
    var res;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Polar-Version': cfg.apiVersion || '2026-10'
        },
        body: JSON.stringify(body)
      });
    } catch (err) {
      return { status: 0, network: true, data: null, detail: '' };
    }
    var text = '';
    try { text = await res.text(); } catch (e) {}
    var data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
    var detail = data && (data.detail || data.message || data.error) ? String(data.detail || data.message || data.error) : '';
    return { status: res.status, network: false, data: data, detail: detail };
  }

  /* ------------------------------------------------------------------ *
   * API calls
   * ------------------------------------------------------------------ */

  async function validateKey(cfg, stored, fetchImpl, storage, now) {
    var res = await apiPost(cfg, '/v1/customer-portal/license-keys/validate', {
      key: stored.key,
      organization_id: cfg.organizationId,
      benefit_id: cfg.benefitId,
      activation_id: stored.activationId
    }, fetchImpl);

    if (res.network || res.status >= 500 || res.status === 429) {
      return { ok: false, reason: 'network', status: res.status };
    }
    if (res.status === 200) {
      var d = res.data || {};
      if (d.benefit_id && cfg.benefitId && d.benefit_id !== cfg.benefitId) {
        return { ok: false, reason: 'invalid', status: res.status };
      }
      stored.lastValidatedAt = now;
      stored.lastOk = true;
      stored.benefitId = cfg.benefitId;
      saveStored(storage, stored);
      return { ok: true, data: d };
    }
    if (res.status === 404 || res.status === 400 || res.status === 403) {
      stored.lastOk = false;
      saveStored(storage, stored);
      return { ok: false, reason: 'invalid', status: res.status, detail: res.detail };
    }
    return { ok: false, reason: 'network', status: res.status };
  }

  async function activateKey(cfg, rawKey, opts) {
    opts = opts || {};
    var key = normalizeKey(rawKey);
    if (!key) return { ok: false, reason: 'empty' };
    var label = opts.label || deviceLabel(opts.userAgent);
    var now = Number(opts.now) || 0;

    var res = await apiPost(cfg, '/v1/customer-portal/license-keys/activate', {
      key: key,
      organization_id: cfg.organizationId,
      label: label
    }, opts.fetchImpl);

    if (res.network) return { ok: false, reason: 'network' };
    if (res.status === 403) return { ok: false, reason: 'limit', detail: res.detail };
    if (res.status === 404) return { ok: false, reason: 'notfound', detail: res.detail };
    if (res.status === 400 || res.status === 422) return { ok: false, reason: 'notfound', detail: res.detail };
    if (res.status !== 200 || !res.data || !res.data.id) {
      return { ok: false, reason: res.status >= 500 ? 'network' : 'notfound', status: res.status };
    }

    var stored = {
      key: key,
      activationId: String(res.data.id),
      benefitId: cfg.benefitId,
      lastValidatedAt: now,
      lastOk: true,
      deviceLabel: label
    };
    saveStored(opts.storage, stored);

    var check = await validateKey(cfg, stored, opts.fetchImpl, opts.storage, now);
    if (check.ok) return { ok: true, stored: stored, data: check.data };
    if (check.reason === 'network') return { ok: true, stored: stored, offline: true };
    clearStored(opts.storage);
    return { ok: false, reason: 'invalid' };
  }

  async function deactivateKey(cfg, stored, fetchImpl) {
    if (!stored) return { ok: true };
    var res = await apiPost(cfg, '/v1/customer-portal/license-keys/deactivate', {
      key: stored.key,
      organization_id: cfg.organizationId,
      activation_id: stored.activationId
    }, fetchImpl);
    if (res.network) return { ok: false, reason: 'network' };
    if (res.status === 204 || res.status === 200 || res.status === 404) return { ok: true };
    return { ok: false, reason: 'http', status: res.status };
  }

  /* ------------------------------------------------------------------ *
   * Manager: one object the UI subscribes to
   * ------------------------------------------------------------------ */

  function createManager(opts) {
    opts = opts || {};
    var cfg = opts.cfg || {};
    var fetchImpl = opts.fetchImpl || function (url, init) { return fetch(url, init); };
    var storage = opts.storage === undefined ? null : opts.storage;
    var nowFn = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
    var userAgent = opts.userAgent || '';
    var listeners = [];

    var state = {
      status: STATUS.UNCONFIGURED,
      pro: false,
      message: MESSAGES.unconfigured,
      offlineRemainingMs: 0,
      configured: false,
      deviceLabel: deviceLabel(userAgent),
      maskedKey: '',
      lastValidatedAt: 0
    };

    function makeState(status, pro, message, stored, remainingMs) {
      return {
        status: status,
        pro: !!pro,
        message: message || '',
        offlineRemainingMs: remainingMs || 0,
        configured: isConfigured(cfg),
        deviceLabel: (stored && stored.deviceLabel) || deviceLabel(userAgent),
        maskedKey: stored ? maskKey(stored.key) : '',
        lastValidatedAt: stored ? stored.lastValidatedAt || 0 : 0
      };
    }

    function emit() {
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](state); } catch (e) {}
      }
    }

    function setState(status, pro, message, stored, remainingMs) {
      state = makeState(status, pro, message, stored, remainingMs);
      emit();
      return state;
    }

    function getState() { return state; }

    function subscribe(fn) {
      listeners.push(fn);
      try { fn(state); } catch (e) {}
      return function () {
        listeners = listeners.filter(function (f) { return f !== fn; });
      };
    }

    async function checkStored(stored) {
      setState(STATUS.CHECKING, false, MESSAGES.checking, stored);
      var res = await validateKey(cfg, stored, fetchImpl, storage, nowFn());
      if (res.ok) return setState(STATUS.PRO, true, MESSAGES.pro, stored);
      if (res.reason === 'invalid') return setState(STATUS.EXPIRED, false, MESSAGES.expired, stored);
      var left = graceRemainingMs(cfg, stored, nowFn());
      if (left > 0) return setState(STATUS.OFFLINE, true, MESSAGES.error, stored, left);
      return setState(STATUS.ERROR, false, MESSAGES.error, stored);
    }

    async function init() {
      if (!isConfigured(cfg)) return setState(STATUS.UNCONFIGURED, false, MESSAGES.unconfigured, null);
      var stored = loadStored(storage);
      if (!stored) return setState(STATUS.FREE, false, MESSAGES.free, null);
      return checkStored(stored);
    }

    async function activate(raw) {
      if (!isConfigured(cfg)) return { ok: false, reason: 'unconfigured' };
      var key = normalizeKey(raw);
      if (!key) {
        var prev0 = state;
        setState(prev0.status, prev0.pro, MESSAGES.empty, loadStored(storage), prev0.offlineRemainingMs);
        return { ok: false, reason: 'empty' };
      }
      var before = state;
      setState(STATUS.CHECKING, before.pro, MESSAGES.checking, loadStored(storage), before.offlineRemainingMs);

      var res = await activateKey(cfg, key, {
        fetchImpl: fetchImpl,
        storage: storage,
        now: nowFn(),
        userAgent: userAgent
      });

      if (res.ok) {
        if (res.offline) {
          var left = graceRemainingMs(cfg, res.stored, nowFn());
          setState(STATUS.OFFLINE, true, MESSAGES.error, res.stored, left);
          return { ok: true, offline: true };
        }
        setState(STATUS.PRO, true, MESSAGES.activated, res.stored);
        return { ok: true };
      }

      var message = MESSAGES[res.reason] || MESSAGES.network;
      var stored = loadStored(storage);
      var graceLeft = stored ? graceRemainingMs(cfg, stored, nowFn()) : 0;
      if (stored && graceLeft > 0) setState(STATUS.OFFLINE, true, message, stored, graceLeft);
      else if (stored) setState(STATUS.EXPIRED, false, message, stored);
      else setState(STATUS.FREE, false, message, null);
      return { ok: false, reason: res.reason };
    }

    async function signOut() {
      if (!isConfigured(cfg)) return { ok: false, reason: 'unconfigured' };
      var stored = loadStored(storage);
      var res = stored ? await deactivateKey(cfg, stored, fetchImpl) : { ok: true };
      clearStored(storage);
      var msg = res.ok
        ? MESSAGES.signout
        : 'Pro was turned off on this device. The licence server could not be reached, so the device may still count toward your 3-device limit — remove it in the billing portal if needed.';
      setState(STATUS.FREE, false, msg, null);
      return res;
    }

    async function retry() {
      if (!isConfigured(cfg)) return state;
      var stored = loadStored(storage);
      if (!stored) return setState(STATUS.FREE, false, MESSAGES.free, null);
      return checkStored(stored);
    }

    /** Called when the tab becomes visible again: one check after 24 hours. */
    async function refreshIfStale() {
      if (!isConfigured(cfg)) return state;
      if (state.status !== STATUS.PRO && state.status !== STATUS.OFFLINE) return state;
      var stored = loadStored(storage);
      if (!stored || !needsRevalidate(cfg, stored, nowFn())) return state;
      return checkStored(stored);
    }

    return {
      init: init,
      activate: activate,
      signOut: signOut,
      retry: retry,
      refreshIfStale: refreshIfStale,
      getState: getState,
      subscribe: subscribe
    };
  }

  /** localStorage that never throws (private windows, blocked storage). */
  function safeStorage() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      var s = window.localStorage;
      var probe = '__pdfstudio_probe__';
      s.setItem(probe, '1');
      s.removeItem(probe);
      return s;
    } catch (e) {
      return null;
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    HOUR_MS: HOUR_MS,
    STATUS: STATUS,
    MESSAGES: MESSAGES,
    isConfigured: isConfigured,
    normalizeKey: normalizeKey,
    maskKey: maskKey,
    deviceLabel: deviceLabel,
    loadStored: loadStored,
    saveStored: saveStored,
    clearStored: clearStored,
    graceRemainingMs: graceRemainingMs,
    needsRevalidate: needsRevalidate,
    validateKey: validateKey,
    activateKey: activateKey,
    deactivateKey: deactivateKey,
    createManager: createManager,
    safeStorage: safeStorage
  };
});
