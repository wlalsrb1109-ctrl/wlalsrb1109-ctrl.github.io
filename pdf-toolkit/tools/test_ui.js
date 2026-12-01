#!/usr/bin/env node
/**
 * test_ui.js — headless-browser test for the PDF Studio page.
 *
 *   NODE_PATH=../testenv/node_modules node pdf-toolkit/tools/test_ui.js
 *
 * It serves the repository over 127.0.0.1, opens /pdf-toolkit/ in headless
 * Chrome, adds real PDFs, rotates and reorders pages, creates a merged PDF,
 * splits it into a ZIP, and checks the downloaded files with pdf-lib.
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
const PORT = 8171;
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

async function waitForFile(dir, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const files = fs.readdirSync(dir).filter((f) => !f.endsWith('.crdownload'));
    if (files.length) {
      // Give the browser a moment to finish writing.
      await new Promise((r) => setTimeout(r, 350));
      return files.map((f) => path.join(dir, f));
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('No file was downloaded');
}

async function makePdf(pageCount, label, size) {
  const doc = await PDFLib.PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage(size);
    page.drawText(label + ' page ' + (i + 1), { x: 50, y: size[1] - 90, size: 20 });
  }
  return await doc.save();
}

let passed = 0;
function ok(name) { passed++; console.log('  ✓ ' + name); }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); }

(async () => {
  const server = await serve();
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-dl-'));
  const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-fx-'));
  const aPath = path.join(fixtures, 'alpha.pdf');
  const bPath = path.join(fixtures, 'beta.pdf');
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
    if (msg.type() === 'error' && !/pagead2|adsbygoogle|ERR_BLOCKED|net::ERR|frame-ancestors|google\.com/.test(msg.text())) {
      pageErrors.push('console: ' + msg.text());
    }
  });

  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });

  try {
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`http://127.0.0.1:${PORT}/pdf-toolkit/`, { waitUntil: 'networkidle2' });
    // Smooth scrolling makes coordinate clicks race the animation; the test wants
    // instant scrolling so every click lands on the element it measured.
    await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });

    /* ---------------- load ---------------- */
    const engines = await page.evaluate(() => ({
      lib: !!window.PDFLib, core: !!window.PDFCore, pdfjs: !!window.pdfjsLib, fflate: !!window.fflate
    }));
    eq(engines, { lib: true, core: true, pdfjs: true, fflate: true });
    ok('pdf-lib, pdf.js and the core module load');

    assert.strictEqual(await page.$eval('h1', (el) => el.textContent.length > 10), true);
    ok('page renders with its heading');

    /* ---------------- add files ---------------- */
    await (await page.$('#fileInput')).uploadFile(aPath, bPath);
    await page.waitForFunction(() => document.querySelectorAll('.page-card').length === 5, { timeout: 20000 });
    eq((await page.$eval('#pagesTitle', (el) => el.textContent)).trim(), '5 pages · 2 files');
    ok('two PDFs add up to five page cards');

    await page.waitForFunction(() => {
      const c = document.querySelector('.page-canvas');
      return c && c.width > 40;
    }, { timeout: 20000 });
    ok('page thumbnails render with pdf.js');

    /* ---------------- rotate ---------------- */
    await page.click('.page-card[data-index="0"] .page-tools button:nth-child(2)');
    await page.waitForFunction(() => {
      const rot = document.querySelector('.page-card[data-index="0"] .page-rot');
      return rot && rot.textContent === '90°';
    }, { timeout: 5000 });
    ok('rotate right sets the page rotation to 90 degrees');

    /* ---------------- move ---------------- */
    const beforeMove = await page.$eval('.page-card[data-index="0"] .page-label', (el) => el.textContent);
    await page.click('.page-card[data-index="0"] .page-tools button:nth-child(4)');
    await page.waitForFunction((label) => {
      const el = document.querySelector('.page-card[data-index="1"] .page-label');
      return el && el.textContent === label;
    }, { timeout: 5000 }, beforeMove);
    ok('moving a page changes the order');

    /* ---------------- merged download ---------------- */
    await page.$eval('#outName', (el) => { el.value = 'studio-test'; });
    await page.click('#mergeBtn');
    const mergedFiles = await waitForFile(downloadDir);
    const mergedPath = mergedFiles.find((f) => f.endsWith('.pdf'));
    assert.ok(mergedPath, 'a PDF was downloaded: ' + mergedFiles.join(', '));
    const mergedBytes = new Uint8Array(fs.readFileSync(mergedPath));
    const merged = await PDFLib.PDFDocument.load(mergedBytes);
    eq(merged.getPageCount(), 5);
    const rotations = merged.getPages().map((p) => p.getRotation().angle);
    assert.strictEqual(rotations[1], 90, 'the rotated page keeps its rotation after being moved: ' + rotations.join(','));
    ok('Create PDF downloads a valid 5-page PDF with the rotation applied (' + fs.statSync(mergedPath).size + ' bytes)');

    await page.waitForFunction(() => !document.querySelector('#resultCard').hidden, { timeout: 5000 });
    ok('the result card appears after generating');

    /* ---------------- split into a zip ---------------- */
    for (const f of fs.readdirSync(downloadDir)) fs.unlinkSync(path.join(downloadDir, f));
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelector('.tab[data-mode="split"]').click();
    });
    await page.waitForFunction(() => document.querySelector('[data-pane="split"]').hidden === false, { timeout: 5000 });
    ok('the Split tab reveals the split panel');
    await page.focus('#rangesInput');
    await page.evaluate(() => {
      const input = document.querySelector('#rangesInput');
      input.value = '1-2, 3-5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => {
      const p = document.querySelector('#splitPreview .sp-head');
      return p && /2 files/.test(p.textContent);
    }, { timeout: 5000 });
    ok('the split preview shows two files before generating');

    await page.click('#splitBtn');
    const zipFiles = await waitForFile(downloadDir);
    const zipPath = zipFiles.find((f) => f.endsWith('.zip'));
    assert.ok(zipPath, 'a ZIP was downloaded: ' + zipFiles.join(', '));
    const entries = fflate.unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    eq(Object.keys(entries).sort(), ['studio-test-p1-2.pdf', 'studio-test-p3-5.pdf']);
    const first = await PDFLib.PDFDocument.load(entries['studio-test-p1-2.pdf']);
    const second = await PDFLib.PDFDocument.load(entries['studio-test-p3-5.pdf']);
    eq([first.getPageCount(), second.getPageCount()], [2, 3]);
    ok('Split downloads a ZIP with the right files and page counts');

    /* ---------------- error handling ---------------- */
    await page.evaluate(() => {
      const input = document.querySelector('#rangesInput');
      input.value = '99';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => {
      const p = document.querySelector('#splitPreview');
      return p && p.classList.contains('is-error');
    }, { timeout: 5000 });
    ok('an out-of-range page number is explained in the panel');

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
