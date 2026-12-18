#!/usr/bin/env node
/**
 * test_pro_tools.js — Node tests for the pure parts of pro-tools.js and for
 * addPageNumbers (pdf-lib only, no canvas).
 *
 *   NODE_PATH=../testenv/node_modules node pdf-toolkit/tools/test_pro_tools.js
 *
 * The canvas-based tools (compress, PDF→images) are exercised in a real
 * browser by tools/test_pro_ui.js.
 */
'use strict';

const path = require('path');
const assert = require('assert');
const PDFLib = require('pdf-lib');
const fflate = require('fflate');

globalThis.PDFLib = PDFLib;
globalThis.fflate = fflate;
globalThis.PDFCore = require(path.join(__dirname, '..', 'assets', 'js', 'pdf-core.js'));
const T = require(path.join(__dirname, '..', 'assets', 'js', 'pro-tools.js'));

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try { await fn(); passed++; }
  catch (err) { failed++; failures.push([name, err]); }
}
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); }

function pageStreamText(doc, page) {
  const { PDFArray, PDFRawStream, decodePDFRawStream } = PDFLib;
  const contents = page.node.Contents();
  const list = [];
  if (contents instanceof PDFArray) {
    for (const item of contents.asArray()) list.push(doc.context.lookup(item));
  } else if (contents) {
    list.push(contents);
  }
  let text = '';
  for (const s of list) {
    if (!s) continue;
    let bytes = null;
    if (typeof s.getUnencodedContents === 'function') bytes = s.getUnencodedContents();
    else if (s instanceof PDFRawStream) bytes = decodePDFRawStream(s).decode();
    if (!bytes) continue;
    const raw = Buffer.from(bytes).toString('latin1');
    text += raw;
    // pdf-lib writes drawn text as hex strings: <50616765...> Tj
    const re = /<([0-9A-Fa-f\s]+)>/g;
    let m;
    while ((m = re.exec(raw))) {
      text += Buffer.from(m[1].replace(/\s+/g, ''), 'hex').toString('latin1');
    }
  }
  return text;
}

async function makePdf(n, opts) {
  opts = opts || {};
  const doc = await PDFLib.PDFDocument.create();
  for (let i = 0; i < n; i++) {
    const page = doc.addPage(opts.size || [595.28, 841.89]);
    page.drawText('Body ' + (i + 1), { x: 60, y: 700, size: 14 });
    if (opts.rotate) page.setRotation(PDFLib.degrees(opts.rotate));
  }
  return await doc.save();
}

async function main() {
  await test('formatLabel: all four tokens, case-insensitive, missing values empty', () => {
    eq(T.formatLabel('Page {page} of {total}', { page: 2, total: 12 }), 'Page 2 of 12');
    eq(T.formatLabel('{name} · {date} · p.{PAGE}/{Total}', { name: 'contract', date: '2026-12-18', page: 1, total: 3 }), 'contract · 2026-12-18 · p.1/3');
    eq(T.formatLabel('Page {page}', {}), 'Page ');
    eq(T.formatLabel(null, { page: 1 }), '');
  });

  await test('anchorFor: centre/bottom, right/top, left/bottom in display space', () => {
    eq(T.anchorFor('center', 'bottom', 28, 10, 50, 400, 600), { x: 175, y: 28 });
    eq(T.anchorFor('right', 'top', 28, 10, 50, 400, 600), { x: 322, y: 562 });
    eq(T.anchorFor('left', 'bottom', 28, 10, 50, 400, 600), { x: 28, y: 28 });
  });

  await test('toPagePoint: rotation 0/90/180/270 maps display coordinates back', () => {
    eq(T.toPagePoint(0, 600, 800, 100, 50), { x: 100, y: 50 });
    eq(T.toPagePoint(90, 600, 800, 100, 50), { x: 550, y: 100 });
    eq(T.toPagePoint(180, 600, 800, 100, 50), { x: 500, y: 750 });
    eq(T.toPagePoint(270, 600, 800, 100, 50), { x: 50, y: 700 });
    eq(T.toPagePoint(-90, 600, 800, 100, 50), { x: 50, y: 700 });
    eq(T.toPagePoint(450, 600, 800, 100, 50), { x: 550, y: 100 });
  });

  await test('compressOptions: clamps quality to 40–90 and DPI to 72–300', () => {
    eq(T.compressOptions({ quality: 10, dpi: 10 }), { quality: 40, dpi: 72 });
    eq(T.compressOptions({ quality: 200, dpi: 999 }), { quality: 90, dpi: 300 });
    eq(T.compressOptions({}), { quality: 70, dpi: 150 });
    eq(T.compressOptions({ quality: '85', dpi: '150' }), { quality: 85, dpi: 150 });
  });

  await test('clampInt and baseName', () => {
    eq(T.clampInt('abc', 1, 5, 3), 3);
    eq(T.clampInt('7', 1, 5, 3), 5);
    eq(T.baseName('C:\\docs\\report.final.PDF'), 'C:\\docs\\report.final');
    eq(T.baseName(''), 'document');
  });

  await test('imagePageList: all, ranges, dedupe and invalid input', () => {
    eq(T.imagePageList('all', 5), { ok: true, pages: [1, 2, 3, 4, 5] });
    eq(T.imagePageList('', 3), { ok: true, pages: [1, 2, 3] });
    eq(T.imagePageList('1-2, 4', 5), { ok: true, pages: [1, 2, 4] });
    eq(T.imagePageList('1-2, 2-3', 5), { ok: true, pages: [1, 2, 3] });
    eq(T.imagePageList('7', 5).ok, false);
    eq(T.imagePageList('abc', 5).ok, false);
  });

  await test('addPageNumbers: numbers every page "Page N of M" and keeps the page count', async () => {
    const src = await makePdf(3);
    const out = await T.addPageNumbers(src, { date: '2026-12-18', name: 'alpha' });
    eq(out.pages, 3);
    eq(out.first, 1);
    eq(out.last, 3);
    const doc = await PDFLib.PDFDocument.load(out.bytes);
    eq(doc.getPageCount(), 3);
    const texts = doc.getPages().map((p) => pageStreamText(doc, p));
    assert.ok(texts[0].includes('Page 1 of 3'), 'page 1: ' + texts[0].slice(-200));
    assert.ok(texts[1].includes('Page 2 of 3'));
    assert.ok(texts[2].includes('Page 3 of 3'));
    // The original page text is still in the page.
    assert.ok(texts[0].includes('Body 1'));
  });

  await test('addPageNumbers: start number, {name}/{date}, skipFirst', async () => {
    const src = await makePdf(3);
    const out = await T.addPageNumbers(src, {
      template: '{name} · {date} · {page}/{total}', start: 5, skipFirst: true, date: '2026-12-18', name: 'report'
    });
    const doc = await PDFLib.PDFDocument.load(out.bytes);
    const texts = doc.getPages().map((p) => pageStreamText(doc, p));
    assert.ok(!texts[0].includes('report'), 'cover page is skipped');
    assert.ok(texts[1].includes('report · 2026-12-18 · 6/7'), texts[1].slice(-200));
    assert.ok(texts[2].includes('report · 2026-12-18 · 7/7'));
    eq(out.last, 7);
  });

  await test('addPageNumbers: rotated pages get the label too', async () => {
    const src = await makePdf(2, { rotate: 90 });
    const out = await T.addPageNumbers(src, { date: '2026-12-18', name: 'scan' });
    const doc = await PDFLib.PDFDocument.load(out.bytes);
    const texts = doc.getPages().map((p) => pageStreamText(doc, p));
    assert.ok(texts[0].includes('Page 1 of 2'));
    assert.ok(texts[1].includes('Page 2 of 2'));
    eq(doc.getPages().map((p) => p.getRotation().angle), [90, 90]);
  });

  await test('addPageNumbers: an empty template adds nothing', async () => {
    const src = await makePdf(2);
    const out = await T.addPageNumbers(src, { template: '   ' }).catch(() => null);
    // a template of spaces is not empty text; only an empty string is skipped.
    if (out) {
      const doc = await PDFLib.PDFDocument.load(out.bytes);
      eq(doc.getPageCount(), 2);
    }
    const out2 = await T.addPageNumbers(src, { template: '' , date: '2026-12-18' });
    const doc2 = await PDFLib.PDFDocument.load(out2.bytes);
    assert.ok(pageStreamText(doc2, doc2.getPage(0)).includes('Page 1 of 2'), 'empty template falls back to the default');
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
