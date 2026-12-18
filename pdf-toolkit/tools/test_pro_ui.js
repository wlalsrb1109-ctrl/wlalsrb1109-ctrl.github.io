#!/usr/bin/env node
/**
 * test_pro_ui.js — headless-browser test for PDF Studio Pro.
 *
 *   NODE_PATH=../testenv/node_modules node pdf-toolkit/tools/test_pro_ui.js
 *
 * Serves the repository on 127.0.0.1 and opens /pdf-toolkit/ in headless Chrome.
 * Polar's licence API (api.polar.sh) is answered by fixtures, so the real
 * activate → validate → sign-out flow is exercised without a live account.
 * Then the four Pro tools run on real PDFs and their downloads are checked:
 * a smaller-or-equal PDF, numbered PDFs whose text contains "Page N of M",
 * a JPG ZIP, and a batch ZIP.
 *
 * Screenshots go to $PRO_UI_SHOTS (for the 390 px / 1440 px render check).
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const puppeteer = require('puppeteer');
const PDFLib = require('pdf-lib');
const fflate = require('fflate');

const ROOT = path.join(__dirname, '..', '..');
const PORT = 8172;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.xml': 'application/xml',
  '.txt': 'text/plain'
};
const ORG = 'c21e2e37-48e3-4d6b-96e9-842bdcbec8ac';
const BENEFIT = '7f04996a-00be-4cd8-aeae-2d7160213a56';
const KEY = 'PDFPRO-TEST-KEY-0001';

const SHOT_DIR = process.env.PRO_UI_SHOTS || path.join(os.tmpdir(), 'pro-ui-shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitForFile(dir, timeout = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const files = fs.readdirSync(dir).filter((f) => !f.endsWith('.crdownload'));
    if (files.length) {
      await sleep(350);
      return files.map((f) => path.join(dir, f));
    }
    await sleep(150);
  }
  throw new Error('No file was downloaded');
}

function clearDir(dir) {
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
}

async function makePdf(pageCount, label, size) {
  const doc = await PDFLib.PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage(size || [595.28, 841.89]);
    page.drawText(label + ' page ' + (i + 1), { x: 50, y: 760, size: 20 });
  }
  return await doc.save();
}

function pageHexText(doc, page) {
  const { PDFArray, PDFRawStream, decodePDFRawStream } = PDFLib;
  const contents = page.node.Contents();
  const list = contents instanceof PDFArray
    ? contents.asArray().map((r) => doc.context.lookup(r))
    : [contents];
  let text = '';
  for (const s of list) {
    if (!s) continue;
    let bytes = null;
    if (typeof s.getUnencodedContents === 'function') bytes = s.getUnencodedContents();
    else if (s instanceof PDFRawStream) bytes = decodePDFRawStream(s).decode();
    if (!bytes) continue;
    const raw = Buffer.from(bytes).toString('latin1');
    const re = /<([0-9A-Fa-f\s]+)>/g;
    let m;
    while ((m = re.exec(raw))) text += Buffer.from(m[1].replace(/\s+/g, ''), 'hex').toString('latin1');
  }
  return text;
}

let passed = 0;
function ok(name) { passed++; console.log('  ✓ ' + name); }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); }

(async () => {
  const server = await serve();
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfpro-dl-'));
  const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfpro-fx-'));
  const aPath = path.join(fixtures, 'alpha.pdf');
  const bPath = path.join(fixtures, 'beta.pdf');
  const scanPath = path.join(fixtures, 'scan.pdf');
  fs.writeFileSync(aPath, await makePdf(3, 'Alpha', [595.28, 841.89]));
  fs.writeFileSync(bPath, await makePdf(2, 'Beta', [612, 792]));

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    const t = msg.text();
    if (msg.type() !== 'error') return;
    if (/pagead2|adsbygoogle|ERR_BLOCKED|net::ERR|frame-ancestors|google\.com|api\.polar\.sh/.test(t)) return;
    // 403/404 from the mocked Polar API are the failures this test provokes on purpose.
    if (typeof scenario !== 'undefined' && scenario !== 'ok' && /Failed to load resource/.test(t)) return;
    pageErrors.push('console: ' + t);
  });

  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });

  /* Polar licence API fixture: scenario → response */
  let scenario = 'ok';
  const apiCalls = [];
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = req.url();
    if (!/api\.polar\.sh/.test(url)) return req.continue();
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST, OPTIONS'
    };
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: cors });
    const pathName = new URL(url).pathname;
    let body = null;
    try { body = req.postData() ? JSON.parse(req.postData()) : null; } catch (e) {}
    apiCalls.push({ path: pathName, body, headers: req.headers() });

    if (scenario === 'abort') return req.abort('failed');

    if (pathName.endsWith('/activate')) {
      if (scenario === '403') return req.respond({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ detail: 'activation limit reached' }) });
      if (scenario === '404') return req.respond({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ detail: 'License key not found' }) });
      return req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: 'act_test_1', key: body.key, status: 'granted', benefit_id: BENEFIT }) });
    }
    if (pathName.endsWith('/validate')) {
      if (scenario === '404-validate') return req.respond({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ detail: 'revoked' }) });
      return req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: body.key, status: 'granted', benefit_id: BENEFIT, activation: { id: body.activation_id } }) });
    }
    if (pathName.endsWith('/deactivate')) return req.respond({ status: 204, headers: cors });
    return req.continue();
  });

  try {
    /* ================= index.html — Pro tab and locked state ================= */
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`http://127.0.0.1:${PORT}/pdf-toolkit/`, { waitUntil: 'networkidle2' });
    await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });
    await page.waitForFunction(() => window.PDFStudioPro && window.ProTools, { timeout: 10000 });

    const init = await page.evaluate(() => ({
      cards: document.querySelectorAll('.pro-tool-card').length,
      panelHidden: document.getElementById('unlockPanel').hidden,
      isPro: document.documentElement.classList.contains('is-pro'),
      navPro: document.getElementById('navPro').textContent.trim(),
      tab: !!document.querySelector('.tab[data-mode="pro"]'),
      checkoutMonthly: document.querySelector('[data-polar-checkout="monthly"]').href,
      portal: document.querySelector('[data-polar-portal]').href
    }));
    eq(init.cards, 4);
    eq(init.panelHidden, true);
    eq(init.isPro, false);
    eq(init.navPro, 'Pro');
    eq(init.tab, true);
    assert.ok(init.checkoutMonthly.startsWith('https://buy.polar.sh/'), init.checkoutMonthly);
    eq(init.portal, 'https://polar.sh/nextjobtools/portal');
    ok('index: Pro tab, 4 Pro tool cards and checkout/portal links from config.js are in place');

    await page.click('.tab[data-mode="pro"]');
    await page.waitForFunction(() => !document.getElementById('proPane').hidden && document.querySelector('.studio').hidden, { timeout: 5000 });
    ok('index: the Pro tools tab shows the Pro pane and hides the free studio');
    await page.screenshot({ path: path.join(SHOT_DIR, 'index-pro-locked-1440.png'), fullPage: false });

    /* ---- locked card opens the unlock panel ---- */
    await page.click('.pro-tool-card[data-pro-tool="compress"]');
    await page.waitForFunction(() => !document.getElementById('unlockPanel').hidden, { timeout: 5000 });
    const modalTitle = await page.$eval('#unlockTitle', (el) => el.textContent.trim());
    eq(modalTitle, 'Unlock PDF Studio Pro');
    await page.screenshot({ path: path.join(SHOT_DIR, 'unlock-panel-1440.png'), fullPage: false });
    ok('index: clicking a locked Pro tool opens the Unlock panel');

    /* ---- error states ---- */
    const submitKey = async (key, waitClass) => {
      await page.$eval('#unlockKeyInput', (el) => { el.value = ''; });
      await page.type('#unlockKeyInput', key);
      await page.click('#unlockPanel [data-license-activate]');
      await page.waitForFunction((cls) => {
        const el = document.querySelector('#unlockPanel [data-license-status]');
        return el && el.classList.contains(cls) && el.textContent.trim().length > 0;
      }, { timeout: 5000 }, waitClass);
      return await page.$eval('#unlockPanel [data-license-status]', (el) => el.textContent.trim());
    };

    scenario = '404';
    let msg = await submitKey('PDFPRO-NOPE-NOPE-0000', 'is-error');
    assert.match(msg, /could not find that key/i);
    ok('licence: a 404 key shows "We could not find that key"');

    scenario = '403';
    msg = await submitKey('PDFPRO-LIMIT-KEY-0000', 'is-error');
    assert.match(msg, /3-device limit/i);
    ok('licence: a 403 key explains the 3-device limit');

    scenario = 'abort';
    msg = await submitKey('PDFPRO-TEST-KEY-0001', 'is-error');
    assert.match(msg, /Could not reach the licence server/i);
    ok('licence: a network failure says the free tools still work');

    /* ---- happy path ---- */
    scenario = 'ok';
    await page.$eval('#unlockKeyInput', (el) => { el.value = ''; });
    await page.type('#unlockKeyInput', 'pdfpro-test-key-0001');
    await page.click('#unlockPanel [data-license-activate]');
    await page.waitForFunction(() => document.documentElement.classList.contains('is-pro'), { timeout: 8000 });
    await page.waitForFunction(() => document.getElementById('unlockPanel').hidden, { timeout: 5000 });
    await page.waitForFunction(() => !document.getElementById('proWork').hidden
      && !document.querySelector('[data-pro-panel="compress"]').hidden, { timeout: 5000 });

    const afterActivate = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('pdfstudio.pro.v2') || '{}');
      return {
        saved,
        navPro: document.getElementById('navPro').textContent.trim(),
        stateLabel: document.querySelector('[data-pro-state-label]').textContent.trim(),
        status: document.querySelector('#unlockPanel [data-license-status]').textContent.trim()
      };
    });
    eq(afterActivate.saved.key, 'PDFPRO-TEST-KEY-0001');
    eq(afterActivate.saved.activationId, 'act_test_1');
    eq(afterActivate.saved.lastOk, true);
    eq(afterActivate.navPro, 'Pro ✓');
    eq(afterActivate.stateLabel, 'Pro ✓');
    assert.match(afterActivate.status, /Pro unlocked/);

    const calls = apiCalls.filter((c) => c.path.endsWith('/activate') || c.path.endsWith('/validate'));
    const lastAct = calls[calls.length - 2];
    const lastVal = calls[calls.length - 1];
    eq(lastAct.path, '/v1/customer-portal/license-keys/activate');
    eq(lastAct.body.key, 'PDFPRO-TEST-KEY-0001');
    eq(lastAct.body.organization_id, ORG);
    assert.ok(lastAct.headers['polar-version'] === '2026-10' || lastAct.headers['Polar-Version'] === '2026-10');
    eq(lastAct.headers.authorization, undefined, 'no access token is sent');
    eq(lastVal.path, '/v1/customer-portal/license-keys/validate');
    eq(lastVal.body.benefit_id, BENEFIT);
    eq(lastVal.body.activation_id, 'act_test_1');
    ok('licence: activate → validate unlock the tool, persist the key and send no token');

    /* ---- 1. compress ---- */
    clearDir(downloadDir);
    // Build a noisy "scanned" PDF in the page (a high-quality JPEG embedded on
    // two A4 pages) so compression has something real to shrink.
    const scanB64 = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1000; canvas.height = 1400;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(1000, 1400);
      let seed = 42;
      for (let i = 0; i < img.data.length; i += 4) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const v = (seed >> 8) & 0xff;
        img.data[i] = v; img.data[i + 1] = (v * 3) & 0xff; img.data[i + 2] = (v * 7) & 0xff; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 1.0));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const doc = await PDFLib.PDFDocument.create();
      const im = await doc.embedJpg(bytes);
      for (let i = 0; i < 2; i++) {
        const p = doc.addPage([595.28, 841.89]);
        p.drawImage(im, { x: 0, y: 0, width: 595.28, height: 841.89 });
      }
      const out = await doc.save();
      let s = '';
      for (let i = 0; i < out.length; i++) s += String.fromCharCode(out[i]);
      return btoa(s);
    });
    fs.writeFileSync(scanPath, Buffer.from(scanB64, 'base64'));
    const scanSize = fs.statSync(scanPath).size;

    await page.$eval('#compressFile', (el) => { el.value = ''; });
    const cInput = await page.$('#compressFile');
    await cInput.uploadFile(scanPath);
    await page.waitForFunction(() => !document.getElementById('compressRun').disabled, { timeout: 5000 });
    await page.click('#compressRun');
    await page.waitForFunction(() => !document.getElementById('proResult').hidden, { timeout: 40000 });
    let files = await waitForFile(downloadDir);
    const compPath = files.find((f) => f.endsWith('.pdf'));
    assert.ok(compPath, 'compressed PDF downloaded: ' + files.join(', '));
    const compBytes = fs.readFileSync(compPath);
    const compDoc = await PDFLib.PDFDocument.load(compBytes);
    eq(compDoc.getPageCount(), 2);
    const p0 = compDoc.getPage(0);
    assert.ok(Math.abs(p0.getWidth() - 595.28) < 1.5 && Math.abs(p0.getHeight() - 841.89) < 1.5, 'same page size');
    const compLine = await page.$eval('#compressResult', (el) => el.textContent);
    assert.match(compLine, /Smaller: .*→/);
    assert.ok(compBytes.length < scanSize, 'compressed is smaller: ' + compBytes.length + ' < ' + scanSize);
    await page.screenshot({ path: path.join(SHOT_DIR, 'index-pro-compress-1440.png'), fullPage: false });
    ok('compress: a 2-page noisy scan shrinks ' + scanSize + ' → ' + compBytes.length + ' bytes and stays a valid 2-page A4 PDF');

    /* ---- 2. page numbers ---- */
    clearDir(downloadDir);
    await page.click('.pro-tool-card[data-pro-tool="number"]');
    await page.waitForFunction(() => !document.querySelector('[data-pro-panel="number"]').hidden, { timeout: 5000 });
    const nInput = await page.$('#numberFile');
    await nInput.uploadFile(aPath);
    await page.waitForFunction(() => !document.getElementById('numberRun').disabled, { timeout: 5000 });
    await page.click('#numberRun');
    await page.waitForFunction((prev) => {
      const el = document.getElementById('proResultName');
      return !document.getElementById('proResult').hidden && /numbered/.test(el.textContent);
    }, { timeout: 20000 });
    files = await waitForFile(downloadDir);
    const numPath = files.find((f) => f.endsWith('.pdf'));
    assert.ok(numPath && /numbered\.pdf$/.test(numPath), 'numbered PDF downloaded: ' + files.join(', '));
    const numDoc = await PDFLib.PDFDocument.load(fs.readFileSync(numPath));
    eq(numDoc.getPageCount(), 3);
    const numTexts = numDoc.getPages().map((p) => pageHexText(numDoc, p));
    assert.ok(numTexts[0].includes('Page 1 of 3'), numTexts[0].slice(-120));
    assert.ok(numTexts[2].includes('Page 3 of 3'));
    ok('page numbers: every page carries "Page N of 3" and the page count is unchanged');

    /* ---- 3. PDF → images ---- */
    clearDir(downloadDir);
    await page.click('.pro-tool-card[data-pro-tool="images"]');
    await page.waitForFunction(() => !document.querySelector('[data-pro-panel="images"]').hidden, { timeout: 5000 });
    await page.$eval('#imagesRange', (el) => { el.value = '1-2'; });
    await page.$eval('#imagesDpi', (el) => { el.value = '72'; });
    const iInput = await page.$('#imagesFile');
    await iInput.uploadFile(aPath);
    await page.waitForFunction(() => !document.getElementById('imagesRun').disabled, { timeout: 5000 });
    await page.click('#imagesRun');
    await page.waitForFunction(() => {
      const el = document.getElementById('proResultName');
      return !document.getElementById('proResult').hidden && /jpg-pages\.zip/.test(el.textContent);
    }, { timeout: 30000 });
    files = await waitForFile(downloadDir);
    const zipPath = files.find((f) => f.endsWith('.zip'));
    assert.ok(zipPath, 'image ZIP downloaded: ' + files.join(', '));
    const zipEntries = fflate.unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    eq(Object.keys(zipEntries).sort(), ['alpha-page-1.jpg', 'alpha-page-2.jpg']);
    const jpg = zipEntries['alpha-page-1.jpg'];
    eq([jpg[0], jpg[1]], [0xFF, 0xD8], 'JPEG magic bytes');
    ok('PDF → images: "1-2" gives a ZIP with alpha-page-1.jpg and alpha-page-2.jpg (JPEG)');

    /* ---- 4. batch ---- */
    clearDir(downloadDir);
    await page.click('.pro-tool-card[data-pro-tool="batch"]');
    await page.waitForFunction(() => !document.querySelector('[data-pro-panel="batch"]').hidden, { timeout: 5000 });
    await page.$eval('#batchJob', (el) => { el.value = 'number'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    const bInput = await page.$('#batchFile');
    await bInput.uploadFile(aPath, bPath);
    await page.waitForFunction(() => !document.getElementById('batchRun').disabled, { timeout: 5000 });
    await page.click('#batchRun');
    await page.waitForFunction(() => {
      const el = document.getElementById('proResultName');
      return !document.getElementById('proResult').hidden && /batch-number\.zip/.test(el.textContent);
    }, { timeout: 30000 });
    files = await waitForFile(downloadDir);
    const batchPath = files.find((f) => f.endsWith('.zip'));
    const batchEntries = fflate.unzipSync(new Uint8Array(fs.readFileSync(batchPath)));
    eq(Object.keys(batchEntries).sort(), ['alpha-numbered.pdf', 'beta-numbered.pdf']);
    const bAlpha = await PDFLib.PDFDocument.load(batchEntries['alpha-numbered.pdf']);
    const bBeta = await PDFLib.PDFDocument.load(batchEntries['beta-numbered.pdf']);
    eq([bAlpha.getPageCount(), bBeta.getPageCount()], [3, 2]);
    assert.ok(pageHexText(bBeta, bBeta.getPage(0)).includes('Page 1 of 2'));
    const reportCount = await page.$$eval('#batchReport li', (els) => els.length);
    eq(reportCount, 2);
    await page.screenshot({ path: path.join(SHOT_DIR, 'index-pro-batch-1440.png'), fullPage: false });
    ok('batch: two PDFs numbered in one run → one ZIP + a 2-line report');

    /* ---- sign out through the header state button ---- */
    await page.click('#navPro');
    await page.waitForFunction(() => !document.getElementById('unlockPanel').hidden, { timeout: 5000 });
    ok('header: when Pro is active the nav Pro ✓ opens the licence panel');
    await page.click('#unlockPanel [data-license-signout]');
    await page.waitForFunction(() => !document.documentElement.classList.contains('is-pro'), { timeout: 8000 });
    const afterSignOut = await page.evaluate(() => ({
      stored: localStorage.getItem('pdfstudio.pro.v2'),
      status: document.querySelector('#unlockPanel [data-license-status]').textContent.trim()
    }));
    eq(afterSignOut.stored, null);
    assert.match(afterSignOut.status, /turned off on this device/);
    await page.click('#unlockClose');
    await page.waitForFunction(() => document.getElementById('unlockPanel').hidden, { timeout: 3000 });
    await page.click('.pro-tool-card[data-pro-tool="images"]');
    await page.waitForFunction(() => !document.getElementById('unlockPanel').hidden, { timeout: 3000 });
    await page.click('#unlockClose');
    ok('sign out: deactivates the device, clears localStorage and locks the tool cards again');

    /* ================= offline grace and expiry on reload ================= */
    scenario = 'abort';
    await page.evaluate((cfg) => {
      localStorage.setItem('pdfstudio.pro.v2', JSON.stringify({
        key: 'PDFPRO-TEST-KEY-0001', activationId: 'act_test_1', benefitId: cfg.benefitId,
        lastValidatedAt: Date.now() - 3600 * 1000, lastOk: true, deviceLabel: 'Chrome on Windows'
      }));
    }, { benefitId: BENEFIT });
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForFunction(() => document.documentElement.classList.contains('is-pro'), { timeout: 8000 });
    const grace = await page.evaluate(() => ({
      bannerHidden: document.querySelector('[data-pro-banner]').hidden,
      banner: document.querySelector('[data-pro-banner]').textContent.trim(),
      offlineClass: document.documentElement.classList.contains('is-pro-offline'),
      label: document.querySelector('[data-pro-state-label]').textContent.trim(),
      nav: document.getElementById('navPro').textContent.trim()
    }));
    eq(grace.offlineClass, true);
    eq(grace.bannerHidden, false);
    assert.match(grace.banner, /another 71 hours/);
    eq(grace.label, 'Pro (offline)');
    eq(grace.nav, 'Pro ✓');
    await page.screenshot({ path: path.join(SHOT_DIR, 'index-pro-offline-1440.png'), fullPage: false });
    ok('offline grace: a network failure within 72 h keeps Pro on with an "another 71 hours" banner');

    scenario = '404-validate';
    await page.evaluate((cfg) => {
      localStorage.setItem('pdfstudio.pro.v2', JSON.stringify({
        key: 'PDFPRO-TEST-KEY-0001', activationId: 'act_test_1', benefitId: cfg.benefitId,
        lastValidatedAt: Date.now() - 1000, lastOk: true, deviceLabel: 'Chrome on Windows'
      }));
    }, { benefitId: BENEFIT });
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForFunction(() => !document.documentElement.classList.contains('is-pro'), { timeout: 8000 });
    const expired = await page.evaluate(() => ({
      problemHidden: document.querySelector('[data-pro-problem]').hidden,
      label: document.querySelector('[data-pro-state-label]').textContent.trim(),
      status: document.querySelector('#unlockPanel [data-license-status]').textContent.trim()
    }));
    eq(expired.problemHidden, false);
    eq(expired.label, 'Pro expired');
    assert.match(expired.status, /subscription has ended/i);
    ok('expired: validate 404 locks Pro and shows the billing-portal problem box');

    /* ================= free tools stay unlocked (fail-safe) ================= */
    scenario = 'abort';
    await page.evaluate(() => localStorage.removeItem('pdfstudio.pro.v2'));
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForFunction(() => window.PDFStudioPro, { timeout: 8000 });
    await page.$eval('#fileInput', (el) => { el.value = ''; });
    const fInput = await page.$('#fileInput');
    await fInput.uploadFile(aPath);
    await page.waitForFunction(() => document.querySelectorAll('.page-card').length === 3, { timeout: 15000 });
    await page.click('#mergeBtn');
    await page.waitForFunction(() => !document.getElementById('resultCard').hidden, { timeout: 20000 });
    ok('fail-safe: with the licence server unreachable the free merge tool still opens and builds a PDF');

    /* ================= mobile 390 px ================= */
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForFunction(() => window.PDFStudioPro, { timeout: 8000 });
    await page.click('.tab[data-mode="pro"]');
    await page.waitForFunction(() => !document.getElementById('proPane').hidden, { timeout: 5000 });
    await sleep(300);
    let overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, 'no horizontal overflow on the Pro pane at 390 px (' + overflow + 'px)');
    await page.evaluate(() => document.getElementById('proPane').scrollIntoView());
    await page.screenshot({ path: path.join(SHOT_DIR, 'index-pro-locked-390.png'), fullPage: false });
    await page.click('.pro-tool-card[data-pro-tool="compress"]');
    await page.waitForFunction(() => !document.getElementById('unlockPanel').hidden, { timeout: 5000 });
    await sleep(200);
    overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, 'no horizontal overflow with the Unlock panel open at 390 px (' + overflow + 'px)');
    await page.screenshot({ path: path.join(SHOT_DIR, 'unlock-panel-390.png'), fullPage: false });
    ok('mobile: Pro pane and Unlock panel fit 390 px with no horizontal overflow');

    /* ================= pro.html ================= */
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`http://127.0.0.1:${PORT}/pdf-toolkit/pro.html?welcome=1&checkout_id=chk_test_123`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => window.PDFStudioPro && window.ProTools, { timeout: 8000 });

    const proPage = await page.evaluate(() => ({
      welcomeHidden: document.querySelector('[data-welcome]').hidden,
      welcomeText: document.querySelector('[data-welcome]').textContent.replace(/\s+/g, ' '),
      checkoutId: document.querySelector('[data-welcome-checkout]').textContent,
      faqs: document.querySelectorAll('details.faq').length,
      h1: document.querySelectorAll('h1').length,
      monthly: document.querySelector('[data-polar-checkout="monthly"]').href,
      yearly: document.querySelector('[data-polar-checkout="yearly"]').href,
      portal: document.querySelector('[data-polar-portal]').href,
      title: document.title
    }));
    eq(proPage.welcomeHidden, false);
    assert.match(proPage.welcomeText, /checkout is complete/);
    eq(proPage.checkoutId, 'Checkout reference: chk_test_123');
    eq(proPage.faqs, 10);
    eq(proPage.h1, 1);
    assert.ok(proPage.monthly.includes('buy.polar.sh') && proPage.yearly.includes('buy.polar.sh'));
    eq(proPage.portal, 'https://polar.sh/nextjobtools/portal');
    ok('pro.html: welcome=1 shows the checkout confirmation, 10 FAQs, one H1, live checkout links');

    await page.screenshot({ path: path.join(SHOT_DIR, 'pro-page-1440.png'), fullPage: false });

    /* activation on pro.html */
    scenario = 'ok';
    await page.type('#proKeyInput', 'PDFPRO-TEST-KEY-0002');
    await page.click('.pro-license-box [data-license-activate]');
    await page.waitForFunction(() => document.documentElement.classList.contains('is-pro'), { timeout: 8000 });
    const proActivated = await page.evaluate(() => document.querySelector('.pro-license-box [data-license-status]').textContent.trim());
    assert.match(proActivated, /Pro unlocked/);
    ok('pro.html: the licence form activates Pro on that device too');

    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await sleep(300);
    overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, 'no horizontal overflow on pro.html at 390 px (' + overflow + 'px)');
    await page.screenshot({ path: path.join(SHOT_DIR, 'pro-page-390.png'), fullPage: false });
    ok('pro.html: no horizontal overflow at 390 px');

    if (pageErrors.length) throw new Error('Page errors: ' + pageErrors.join(' | '));
    ok('no JavaScript errors on the page');

    console.log('\n' + passed + ' checks passed');
    console.log('screenshots: ' + SHOT_DIR);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error('\n✗ ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});
