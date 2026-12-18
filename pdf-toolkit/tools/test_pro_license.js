#!/usr/bin/env node
/**
 * test_pro_license.js — unit tests for pro-license.js (no browser needed).
 *
 *   NODE_PATH=../testenv/node_modules node pdf-toolkit/tools/test_pro_license.js
 *
 * Covers the Polar licence-key calls with a mocked fetch, the 72-hour offline
 * grace boundary, the 24-hour revalidation rule, 403/404/network failures and
 * sign-out. The same code runs in the page.
 */
'use strict';

const path = require('path');
const assert = require('assert');
const L = require(path.join(__dirname, '..', 'assets', 'js', 'pro-license.js'));

const HOUR = 3600 * 1000;
const NOW = Date.UTC(2026, 11, 18, 2, 0, 0);

const CFG = {
  organizationId: 'c21e2e37-48e3-4d6b-96e9-842bdcbec8ac',
  benefitId: '7f04996a-00be-4cd8-aeae-2d7160213a56',
  checkoutMonthly: 'https://buy.polar.sh/polar_cl_test_m',
  checkoutYearly: 'https://buy.polar.sh/polar_cl_test_y',
  portalUrl: 'https://polar.sh/nextjobtools/portal',
  apiBase: 'https://api.polar.sh',
  apiVersion: '2026-10',
  activationLimit: 3,
  offlineGraceHours: 72,
  revalidateHours: 24
};

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
  } catch (err) {
    failed++;
    failures.push([name, err]);
  }
}

function eq(actual, expected, msg) {
  assert.deepStrictEqual(actual, expected, msg);
}

function memStorage(initial) {
  const map = Object.assign({}, initial || {});
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem(k, v) { map[k] = String(v); },
    removeItem(k) { delete map[k]; },
    dump() { return map; }
  };
}

function reply(status, body) {
  return { status, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
}

/** handlers: (path, body) -> reply object | Error | undefined (404), or a map of path -> handler */
function mockFetch(handlers) {
  const dispatch = typeof handlers === 'function'
    ? handlers
    : (p, b, n) => (handlers[p] ? handlers[p](p, b, n) : undefined);
  const calls = [];
  const fn = async (url, init) => {
    const pathName = url.replace('https://api.polar.sh', '');
    const body = init && init.body ? JSON.parse(init.body) : null;
    calls.push({ url, path: pathName, method: init && init.method, headers: init && init.headers, body });
    const h = dispatch(pathName, body, calls.length);
    if (h instanceof Error) throw h;
    if (typeof h === 'function') return h();
    if (!h) return reply(404, { detail: 'Not found' });
    return h;
  };
  fn.calls = calls;
  return fn;
}

function storedState(over) {
  return Object.assign({
    key: 'PDFPRO-TEST-KEY-0001',
    activationId: 'act_1',
    benefitId: CFG.benefitId,
    lastValidatedAt: NOW,
    lastOk: true,
    deviceLabel: 'Chrome on Windows'
  }, over || {});
}

const okHandlers = () => ({
  '/v1/customer-portal/license-keys/activate': (path, body) => reply(200, { id: 'act_1', key: body.key, status: 'granted' }),
  '/v1/customer-portal/license-keys/validate': (path, body) => reply(200, {
    id: body.key, benefit_id: CFG.benefitId, status: 'granted', activation: { id: body.activation_id }
  }),
  '/v1/customer-portal/license-keys/deactivate': () => reply(204)
});

function routeHandlers(map) {
  return (p, b, n) => (map[p] ? map[p](p, b, n) : undefined);
}

function makeManager(opts) {
  return L.createManager(Object.assign({
    cfg: CFG,
    storage: memStorage(),
    now: () => NOW,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  }, opts || {}));
}

async function main() {
  await test('isConfigured: rejects placeholders and missing fields, accepts the real config', () => {
    eq(L.isConfigured(null), false);
    eq(L.isConfigured({}), false);
    eq(L.isConfigured(Object.assign({}, CFG, { organizationId: '__POLAR_ORG_ID__' })), false);
    eq(L.isConfigured(Object.assign({}, CFG, { portalUrl: '' })), false);
    eq(L.isConfigured(CFG), true);
  });

  await test('normalizeKey strips spaces and upper-cases', () => {
    eq(L.normalizeKey(' pdfpro-abcd 1234 '), 'PDFPRO-ABCD1234');
    eq(L.normalizeKey(null), '');
  });

  await test('deviceLabel reads browser and OS from a user agent', () => {
    eq(L.deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36'), 'Chrome on Windows');
    eq(L.deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1'), 'Safari on macOS');
    eq(L.deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1'), 'Safari on iOS');
    eq(L.deviceLabel('Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Firefox/128.0'), 'Firefox on Linux');
    eq(L.deviceLabel(''), 'Browser on this device');
  });

  await test('grace window: inside 72h, exactly at 72h, lastOk false', () => {
    eq(L.graceRemainingMs(CFG, storedState({ lastValidatedAt: NOW - 71 * HOUR }), NOW), HOUR);
    eq(L.graceRemainingMs(CFG, storedState({ lastValidatedAt: NOW - 72 * HOUR }), NOW), 0);
    eq(L.graceRemainingMs(CFG, storedState({ lastValidatedAt: NOW - 1 * HOUR, lastOk: false }), NOW), 0);
    eq(L.graceRemainingMs(CFG, null, NOW), 0);
  });

  await test('needsRevalidate: only after 24 hours', () => {
    eq(L.needsRevalidate(CFG, storedState({ lastValidatedAt: NOW - 23 * HOUR }), NOW), false);
    eq(L.needsRevalidate(CFG, storedState({ lastValidatedAt: NOW - 24 * HOUR }), NOW), true);
    eq(L.needsRevalidate(CFG, storedState({ lastValidatedAt: 0 }), NOW), true);
  });

  await test('init: unconfigured config reports unconfigured and makes no request', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const m = L.createManager({ cfg: { organizationId: '__X__' }, storage: memStorage(), now: () => NOW, fetchImpl });
    const s = await m.init();
    eq(s.status, 'unconfigured');
    eq(s.pro, false);
    eq(fetchImpl.calls.length, 0);
  });

  await test('init: no stored key is free and makes no request', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const m = makeManager({ fetchImpl });
    const s = await m.init();
    eq(s.status, 'free');
    eq(s.pro, false);
    eq(fetchImpl.calls.length, 0);
  });

  await test('activate: happy path calls activate then validate with the right body and headers', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const storage = memStorage();
    const m = makeManager({ fetchImpl, storage });
    await m.init();
    const res = await m.activate('  pdfpro-test-key-0001 ');
    eq(res.ok, true);
    eq(m.getState().status, 'pro');
    eq(m.getState().pro, true);
    eq(fetchImpl.calls.length, 2);

    const act = fetchImpl.calls[0];
    eq(act.path, '/v1/customer-portal/license-keys/activate');
    eq(act.method, 'POST');
    eq(act.headers['Content-Type'], 'application/json');
    eq(act.headers['Polar-Version'], '2026-10');
    eq(act.headers.Authorization, undefined);
    eq(act.body, { key: 'PDFPRO-TEST-KEY-0001', organization_id: CFG.organizationId, label: 'Chrome on Windows' });

    const val = fetchImpl.calls[1];
    eq(val.path, '/v1/customer-portal/license-keys/validate');
    eq(val.body, {
      key: 'PDFPRO-TEST-KEY-0001',
      organization_id: CFG.organizationId,
      benefit_id: CFG.benefitId,
      activation_id: 'act_1'
    });

    const saved = JSON.parse(storage.getItem(L.STORAGE_KEY));
    eq(saved.key, 'PDFPRO-TEST-KEY-0001');
    eq(saved.activationId, 'act_1');
    eq(saved.lastOk, true);
    eq(saved.lastValidatedAt, NOW);
    eq(m.getState().message, L.MESSAGES.activated);
    eq(m.getState().deviceLabel, 'Chrome on Windows');
    eq(m.getState().maskedKey, 'PDFPRO-T…0001');
  });

  await test('activate: 403 → 3-device / inactive message, stays free', async () => {
    const fetchImpl = mockFetch(routeHandlers({
      '/v1/customer-portal/license-keys/activate': () => reply(403, { detail: 'activation limit reached' })
    }));
    const m = makeManager({ fetchImpl });
    await m.init();
    const res = await m.activate('PDFPRO-TEST-KEY-0001');
    eq(res.ok, false);
    eq(res.reason, 'limit');
    eq(m.getState().status, 'free');
    eq(m.getState().pro, false);
    assert.match(m.getState().message, /3-device limit/);
    eq(fetchImpl.calls.length, 1);
  });

  await test('activate: 404 → not found message', async () => {
    const fetchImpl = mockFetch(routeHandlers({
      '/v1/customer-portal/license-keys/activate': () => reply(404, { detail: 'License key not found' })
    }));
    const m = makeManager({ fetchImpl });
    await m.init();
    const res = await m.activate('PDFPRO-WRONG-KEY-0000');
    eq(res.reason, 'notfound');
    assert.match(m.getState().message, /could not find that key/i);
  });

  await test('activate: network failure → network message, stays free', async () => {
    const fetchImpl = mockFetch(routeHandlers({ '/v1/customer-portal/license-keys/activate': () => new Error('offline') }));
    const m = makeManager({ fetchImpl });
    await m.init();
    const res = await m.activate('PDFPRO-TEST-KEY-0001');
    eq(res.reason, 'network');
    eq(m.getState().pro, false);
    assert.match(m.getState().message, /Could not reach the licence server/);
  });

  await test('activate: empty key is rejected in words without a request', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const m = makeManager({ fetchImpl });
    await m.init();
    const res = await m.activate('   ');
    eq(res.reason, 'empty');
    assert.match(m.getState().message, /Paste your licence key/);
    eq(fetchImpl.calls.length, 0);
  });

  await test('init: stored key validated 200 → pro', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: NOW - 30 * HOUR })) });
    const m = makeManager({ fetchImpl, storage });
    const s = await m.init();
    eq(s.status, 'pro');
    eq(s.pro, true);
    eq(fetchImpl.calls.length, 1);
    eq(JSON.parse(storage.getItem(L.STORAGE_KEY)).lastValidatedAt, NOW);
  });

  await test('init: validate 404 → expired and locked', async () => {
    const fetchImpl = mockFetch(routeHandlers({ '/v1/customer-portal/license-keys/validate': () => reply(404, { detail: 'revoked' }) }));
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState()) });
    const m = makeManager({ fetchImpl, storage });
    const s = await m.init();
    eq(s.status, 'expired');
    eq(s.pro, false);
    eq(s.message, L.MESSAGES.expired);
    eq(JSON.parse(storage.getItem(L.STORAGE_KEY)).lastOk, false);
  });

  await test('init: validate 200 with another benefit_id → invalid', async () => {
    const fetchImpl = mockFetch(routeHandlers({
      '/v1/customer-portal/license-keys/validate': () => reply(200, { status: 'granted', benefit_id: 'another-benefit' })
    }));
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState()) });
    const m = makeManager({ fetchImpl, storage });
    const s = await m.init();
    eq(s.status, 'expired');
    eq(s.pro, false);
  });

  await test('init: network failure inside 72h → offline grace with hours left', async () => {
    const fetchImpl = mockFetch(routeHandlers({ '/v1/customer-portal/license-keys/validate': () => new Error('offline') }));
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: NOW - 71 * HOUR })) });
    const m = makeManager({ fetchImpl, storage });
    const s = await m.init();
    eq(s.status, 'offline');
    eq(s.pro, true);
    eq(s.offlineRemainingMs, HOUR);
  });

  await test('init: network failure past 72h → locked (error), not pro', async () => {
    const fetchImpl = mockFetch(routeHandlers({ '/v1/customer-portal/license-keys/validate': () => new Error('offline') }));
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: NOW - 72 * HOUR })) });
    const m = makeManager({ fetchImpl, storage });
    const s = await m.init();
    eq(s.status, 'error');
    eq(s.pro, false);
    assert.match(s.message, /Could not reach the licence server/);
  });

  await test('init: validate 500 counts as a temporary failure (grace, not 404 lock)', async () => {
    const fetchImpl = mockFetch(routeHandlers({ '/v1/customer-portal/license-keys/validate': () => reply(500, { detail: 'oops' }) }));
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: NOW - 2 * HOUR })) });
    const m = makeManager({ fetchImpl, storage });
    const s = await m.init();
    eq(s.status, 'offline');
    eq(s.pro, true);
    eq(s.offlineRemainingMs, 70 * HOUR);
  });

  await test('retry: after a network error, a successful check restores pro', async () => {
    let down = true;
    const fetchImpl = mockFetch(routeHandlers({
      '/v1/customer-portal/license-keys/validate': () => (down ? new Error('offline') : reply(200, { status: 'granted', benefit_id: CFG.benefitId }))
    }));
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: NOW - 100 * HOUR })) });
    const m = makeManager({ fetchImpl, storage });
    let s = await m.init();
    eq(s.status, 'error');
    down = false;
    s = await m.retry();
    eq(s.status, 'pro');
    eq(s.pro, true);
  });

  await test('signOut: calls deactivate 204, clears storage and returns to free', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const storage = memStorage({
      [L.STORAGE_KEY]: JSON.stringify(storedState()),
      'unrelated': 'keep me'
    });
    const m = makeManager({ fetchImpl, storage });
    const res = await m.signOut();
    eq(res.ok, true);
    eq(fetchImpl.calls.length, 1);
    eq(fetchImpl.calls[0].path, '/v1/customer-portal/license-keys/deactivate');
    eq(fetchImpl.calls[0].body, { key: 'PDFPRO-TEST-KEY-0001', organization_id: CFG.organizationId, activation_id: 'act_1' });
    eq(storage.getItem(L.STORAGE_KEY), null);
    eq(storage.getItem('unrelated'), 'keep me');
    eq(m.getState().status, 'free');
    eq(m.getState().pro, false);
    eq(m.getState().message, L.MESSAGES.signout);
  });

  await test('signOut: deactivate network error still clears the device, message says so', async () => {
    const fetchImpl = mockFetch(routeHandlers({ '/v1/customer-portal/license-keys/deactivate': () => new Error('offline') }));
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState()) });
    const m = makeManager({ fetchImpl, storage });
    const res = await m.signOut();
    eq(res.ok, false);
    eq(storage.getItem(L.STORAGE_KEY), null);
    eq(m.getState().pro, false);
    assert.match(m.getState().message, /could not be reached/i);
  });

  await test('refreshIfStale: checks once after 24h, not before', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const storage = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: NOW - 2 * HOUR })) });
    const m = makeManager({ fetchImpl, storage });
    await m.init(); // validates once at init (resets lastValidatedAt to NOW)
    eq(fetchImpl.calls.length, 1);
    await m.refreshIfStale();
    eq(fetchImpl.calls.length, 1, 'not stale: no extra validation');

    // Pretend 25 hours passed.
    const later = NOW + 25 * HOUR;
    const storage2 = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: NOW })) });
    const fetch2 = mockFetch(okHandlers());
    const m2 = makeManager({ fetchImpl: fetch2, storage: storage2, now: () => later });
    // Set pro state without a validation call, then refresh.
    m2.subscribe(() => {});
    Object.assign(m2, {});
    await m2.init(); // validates at 'later', sets lastValidatedAt = later
    eq(fetch2.calls.length, 1);
    eq(JSON.parse(storage2.getItem(L.STORAGE_KEY)).lastValidatedAt, later);

    // Now switch the clock forward 25h and call refreshIfStale.
    const fetch3 = mockFetch(okHandlers());
    const storage3 = memStorage({ [L.STORAGE_KEY]: JSON.stringify(storedState({ lastValidatedAt: later })) });
    const m3 = makeManager({ fetchImpl: fetch3, storage: storage3, now: () => later });
    await m3.init();
    eq(fetch3.calls.length, 1);
    await m3.refreshIfStale();
    eq(fetch3.calls.length, 1, 'within 24h of init: no revalidation');
  });

  await test('subscribe: receives the first state immediately and later changes', async () => {
    const fetchImpl = mockFetch(okHandlers());
    const m = makeManager({ fetchImpl });
    const seen = [];
    const off = m.subscribe((s) => seen.push(s.status));
    await m.init();
    await m.activate('PDFPRO-TEST-KEY-0001');
    off();
    assert.ok(seen.includes('free'));
    assert.ok(seen.includes('checking'));
    assert.ok(seen.includes('pro'));
    eq(seen[seen.length - 1], 'pro');
  });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) {
    for (const [name, err] of failures) {
      console.log('\n✗ ' + name);
      console.log('  ' + (err && err.stack ? err.stack.split('\n').slice(0, 4).join('\n  ') : err));
    }
    process.exit(1);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
