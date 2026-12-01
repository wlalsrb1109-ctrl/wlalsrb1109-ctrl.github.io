#!/usr/bin/env node
/**
 * test_ui.js — headless-browser test for the Image Toolkit page.
 *
 *   NODE_PATH=../testenv/node_modules node image-toolkit/tools/test_ui.js
 *
 * Adds real photos, checks the per-file and total savings, changes the resize
 * target, converts to WebP, downloads the ZIP and inspects its contents. If a
 * HEIC sample is available at tools/assets/sample.heic it is converted too.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const puppeteer = require('puppeteer');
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

async function waitForFile(dir, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const files = fs.readdirSync(dir).filter((f) => !f.endsWith('.crdownload'));
    if (files.length) {
      await new Promise((r) => setTimeout(r, 400));
      return files.map((f) => path.join(dir, f));
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('No file was downloaded');
}

let passed = 0;
function ok(name) { passed++; console.log('  ✓ ' + name); }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); }

(async () => {
  const server = await serve();
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'img-dl-'));
  const photo = path.join(__dirname, 'assets', 'test-photo.jpg');
  const transparent = path.join(__dirname, 'assets', 'test-transparent.png');
  const heic = path.join(__dirname, 'assets', 'sample.heic');
  assert.ok(fs.existsSync(photo), 'fixture ' + photo + ' is missing');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/pagead2|adsbygoogle|ERR_BLOCKED|net::ERR|frame-ancestors|google\.com/.test(msg.text())) {
      pageErrors.push('console: ' + msg.text());
    }
  });

  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });

  try {
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`http://127.0.0.1:${PORT}/image-toolkit/`, { waitUntil: 'networkidle2' });
    await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });

    const engines = await page.evaluate(() => ({ core: !!window.ImageCore, fflate: !!window.fflate }));
    eq(engines, { core: true, fflate: true });
    ok('the core module and ZIP library load');

    /* ---------------- add photos ---------------- */
    await (await page.$('#fileInput')).uploadFile(photo, transparent);
    await page.waitForFunction(() => document.querySelectorAll('.img-row').length === 2, { timeout: 20000 });
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll('.img-row')];
      return rows.length === 2 && rows.every((r) => r.classList.contains('is-done'));
    }, { timeout: 40000 });
    ok('both images are processed and marked done');

    const summary = await page.evaluate(() => ({
      saved: document.querySelector('#sumSaved').textContent,
      before: document.querySelector('#sumBefore').textContent,
      after: document.querySelector('#sumAfter').textContent,
      count: document.querySelector('#sumCount').textContent
    }));
    assert.match(summary.saved, /^\d+%$/, 'saving shown: ' + summary.saved);
    assert.ok(parseInt(summary.saved, 10) > 50, 'photos should compress by more than half: ' + summary.saved);
    ok('the summary reports a real saving (' + summary.before + ' → ' + summary.after + ', ' + summary.saved + ')');

    const firstMeta = await page.$eval('.img-row .img-meta', (el) => el.textContent);
    assert.match(firstMeta, /1920 × 1280/, 'photo resized to 1920 × 1280: ' + firstMeta);
    ok('the long side is limited to 1920 px by default');

    /* ---------------- resize to 800 ---------------- */
    await page.evaluate(() => {
      const input = document.querySelector('#maxSide');
      input.value = '800';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll('.img-row')];
      return rows.length === 2 && rows.every((r) => r.classList.contains('is-done')) &&
        /800 × 533/.test(rows[0].querySelector('.img-meta').textContent);
    }, { timeout: 40000 });
    ok('changing the target size re-processes the batch (800 × 533)');

    /* ---------------- convert to WebP ---------------- */
    await page.evaluate(() => document.querySelector('[data-format="webp"]').click());
    await page.waitForFunction(() => {
      const links = [...document.querySelectorAll('.img-actions a[download]')];
      return links.length === 2 && links.every((a) => /\.webp$/.test(a.getAttribute('download')));
    }, { timeout: 40000 });
    ok('WebP conversion renames both downloads to .webp');

    /* ---------------- zip ---------------- */
    await page.click('#zipBtn');
    const files = await waitForFile(downloadDir);
    const zipPath = files.find((f) => f.endsWith('.zip'));
    assert.ok(zipPath, 'a ZIP was downloaded: ' + files.join(', '));
    const entries = fflate.unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    const names = Object.keys(entries).sort();
    eq(names, ['test-photo-compressed.webp', 'test-transparent-compressed.webp']);
    const originalSize = fs.statSync(photo).size;
    assert.ok(entries['test-photo-compressed.webp'].length < originalSize / 2,
      'the zipped WebP is much smaller than the original JPEG (' + entries['test-photo-compressed.webp'].length + ' vs ' + originalSize + ')');
    ok('Download all produces a ZIP with the expected names and smaller files');

    /* ---------------- HEIC ---------------- */
    if (fs.existsSync(heic)) {
      await (await page.$('#fileInput')).uploadFile(heic);
      await page.waitForFunction(() => {
        const rows = [...document.querySelectorAll('.img-row')];
        const row = rows.find((r) => /sample\.heic/i.test(r.querySelector('.img-name').textContent));
        return row && row.classList.contains('is-done');
      }, { timeout: 60000 });
      const heicDownload = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.img-row')];
        const row = rows.find((r) => /sample\.heic/i.test(r.querySelector('.img-name').textContent));
        const a = row.querySelector('.img-actions a[download]');
        return { name: a.getAttribute('download'), meta: row.querySelector('.img-meta').textContent };
      });
      assert.match(heicDownload.name, /\.webp$/, 'HEIC converted to the chosen format: ' + heicDownload.name);
      assert.ok(!/error|failed/i.test(heicDownload.meta), 'HEIC row has no error: ' + heicDownload.meta);
      ok('a real HEIC photo converts in the browser (' + heicDownload.meta + ')');
    } else {
      console.log('  · HEIC check skipped (tools/assets/sample.heic not present)');
    }

    /* ---------------- mobile ---------------- */
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await new Promise((r) => setTimeout(r, 500));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, 'no horizontal overflow on a phone (' + overflow + 'px)');
    ok('no horizontal overflow at 390 px');

    if (pageErrors.length) throw new Error('Page errors: ' + pageErrors.join(' | '));
    ok('no JavaScript errors on the page');

    console.log('\n' + passed + ' checks passed');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error('\n✗ ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});
