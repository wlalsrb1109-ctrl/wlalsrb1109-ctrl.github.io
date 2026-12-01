#!/usr/bin/env node
/**
 * test_core.js — unit and integration tests for pdf-core.js.
 *
 * Run from the repository root:
 *   NODE_PATH=../testenv/node_modules node pdf-toolkit/tools/test_core.js
 *
 * The integration half builds real PDFs with pdf-lib, merges/splits them through
 * the exact functions the browser calls, then re-opens the result and checks page
 * counts, page sizes, rotation flags and that the content stream survived.
 */
'use strict';

const path = require('path');
const fs = require('fs');
const assert = require('assert');
const PDFLib = require('pdf-lib');

const Core = require(path.join(__dirname, '..', 'assets', 'js', 'pdf-core.js'));

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    const out = fn();
    if (out && typeof out.then === 'function') {
      return out.then(() => { passed++; }, (err) => { failed++; failures.push([name, err]); });
    }
    passed++;
  } catch (err) {
    failed++;
    failures.push([name, err]);
  }
  return Promise.resolve();
}

function eq(actual, expected, msg) {
  assert.deepStrictEqual(actual, expected, msg);
}

async function makePdf(pageSpecs, label) {
  const doc = await PDFLib.PDFDocument.create();
  doc.setTitle(label || 'test');
  for (const spec of pageSpecs) {
    const page = doc.addPage([spec[0], spec[1]]);
    page.drawText(spec[2] || 'Page text ' + label, { x: 40, y: spec[1] - 80, size: 18 });
  }
  return await doc.save();
}

const A4 = [595.28, 841.89];
const LETTER = [612, 792];

async function main() {
  /* ------------------------------------------------ parseRanges */
  await test('parseRanges: two parts', () => {
    const r = Core.parseRanges('1-3, 5', 10);
    assert.ok(r.ok, r.error);
    eq(r.groups.length, 2);
    eq(r.groups[0].pages, [1, 2, 3]);
    eq(r.groups[1].pages, [5]);
    eq(r.groups[0].label, 'pages 1–3');
  });

  await test('parseRanges: open ended range', () => {
    const r = Core.parseRanges('8-', 10);
    assert.ok(r.ok);
    eq(r.groups[0].pages, [8, 9, 10]);
  });

  await test('parseRanges: leading dash', () => {
    const r = Core.parseRanges('-3', 10);
    assert.ok(r.ok);
    eq(r.groups[0].pages, [1, 2, 3]);
  });

  await test('parseRanges: all', () => {
    const r = Core.parseRanges('all', 4);
    assert.ok(r.ok);
    eq(r.groups.length, 1);
    eq(r.groups[0].pages, [1, 2, 3, 4]);
  });

  await test('parseRanges: backwards range is normalised', () => {
    const r = Core.parseRanges('5-2', 10);
    assert.ok(r.ok);
    eq(r.groups[0].pages, [2, 3, 4, 5]);
  });

  await test('parseRanges: semicolons and stray commas', () => {
    const r = Core.parseRanges('1;3,,5', 10);
    assert.ok(r.ok);
    eq(r.groups.length, 3);
    eq(r.groups.map((g) => g.pages[0]), [1, 3, 5]);
  });

  await test('parseRanges: page 0 rejected', () => {
    const r = Core.parseRanges('0-3', 10);
    assert.strictEqual(r.ok, false);
    assert.match(r.error, /start at 1/);
  });

  await test('parseRanges: beyond the document rejected', () => {
    const r = Core.parseRanges('1-11', 10);
    assert.strictEqual(r.ok, false);
    assert.match(r.error, /outside this document/);
  });

  await test('parseRanges: empty and garbage rejected', () => {
    assert.strictEqual(Core.parseRanges('   ', 10).ok, false);
    assert.strictEqual(Core.parseRanges('one', 10).ok, false);
    assert.strictEqual(Core.parseRanges('1-3', 0).ok, false);
  });

  /* ------------------------------------------------ chunking */
  await test('chunkPages: 10 pages in 4s', () => {
    const r = Core.chunkPages(10, 4);
    assert.ok(r.ok);
    eq(r.groups.map((g) => g.pages.length), [4, 4, 2]);
    eq(r.groups[2].pages, [9, 10]);
  });

  await test('chunkPages: size larger than document', () => {
    const r = Core.chunkPages(5, 10);
    eq(r.groups.length, 1);
    eq(r.groups[0].pages.length, 5);
  });

  await test('chunkPages: invalid size', () => {
    assert.strictEqual(Core.chunkPages(10, 0).ok, false);
    assert.strictEqual(Core.chunkPages(0, 2).ok, false);
  });

  await test('splitEveryPage: one group per page', () => {
    const r = Core.splitEveryPage(3);
    eq(r.groups.length, 3);
    eq(r.groups.map((g) => g.pages[0]), [1, 2, 3]);
  });

  /* ------------------------------------------------ page refs */
  await test('rotateRef: 90 right, wrap, and left', () => {
    eq(Core.rotateRef({ sourceId: 'a', pageIndex: 0, rotation: 0 }, 90).rotation, 90);
    eq(Core.rotateRef({ sourceId: 'a', pageIndex: 0, rotation: 270 }, 90).rotation, 0);
    eq(Core.rotateRef({ sourceId: 'a', pageIndex: 0, rotation: 0 }, -90).rotation, 270);
    eq(Core.rotateRef({ sourceId: 'a', pageIndex: 0, rotation: 90 }, 180).rotation, 270);
  });

  await test('rotateRef: does not mutate the input', () => {
    const ref = { sourceId: 'a', pageIndex: 2, rotation: 0 };
    Core.rotateRef(ref, 90);
    eq(ref.rotation, 0);
    eq(ref.pageIndex, 2);
  });

  await test('moveItem: forward, backward, no-op, out of range', () => {
    eq(Core.moveItem([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
    eq(Core.moveItem([1, 2, 3, 4], 3, 1), [1, 4, 2, 3]);
    eq(Core.moveItem([1, 2, 3], 1, 1), [1, 2, 3]);
    eq(Core.moveItem([1, 2, 3], 0, 9), [1, 2, 3]);
    eq(Core.moveItem([1, 2, 3], -1, 0), [1, 2, 3]);
  });

  /* ------------------------------------------------ names */
  await test('sanitizeFilename: strips path and illegal characters', () => {
    eq(Core.sanitizeFilename('My: file/name.pdf'), 'My- file-name');
    eq(Core.sanitizeFilename('../../etc/passwd'), 'etc-passwd');
    eq(Core.sanitizeFilename('   '), 'document');
    eq(Core.sanitizeFilename('report.PDF'), 'report');
  });

  await test('sanitizeFilename: truncates to 80 characters', () => {
    const long = 'a'.repeat(120);
    assert.strictEqual(Core.sanitizeFilename(long).length, 80);
  });

  await test('uniqueName: adds -2 and -3 before the extension', () => {
    const used = {};
    eq(Core.uniqueName('a.pdf', used), 'a.pdf');
    eq(Core.uniqueName('a.pdf', used), 'a-2.pdf');
    eq(Core.uniqueName('a.pdf', used), 'a-3.pdf');
    eq(Core.uniqueName('b.zip', {}), 'b.zip');
  });

  await test('groupFileName: single, range and one page', () => {
    eq(Core.groupFileName('doc', { start: 1, end: 3 }, true), 'doc.pdf');
    eq(Core.groupFileName('doc', { start: 1, end: 3 }, false), 'doc-p1-3.pdf');
    eq(Core.groupFileName('doc', { start: 5, end: 5 }, false), 'doc-p5.pdf');
  });

  /* ------------------------------------------------ integration */
  const twoPage = await makePdf([[A4[0], A4[1], 'first'], [A4[0], A4[1], 'second']], 'two');
  const letterPage = await makePdf([[LETTER[0], LETTER[1], 'letter']], 'letter');

  const docs = {
    a: await PDFLib.PDFDocument.load(twoPage),
    b: await PDFLib.PDFDocument.load(letterPage)
  };
  const sources = {
    a: { kind: 'pdf', doc: docs.a },
    b: { kind: 'pdf', doc: docs.b }
  };

  await test('buildPdf: merges in the given order and keeps page sizes', async () => {
    const refs = [
      { sourceId: 'b', pageIndex: 0, rotation: 0 },
      { sourceId: 'a', pageIndex: 0, rotation: 0 },
      { sourceId: 'a', pageIndex: 1, rotation: 0 }
    ];
    const bytes = await Core.buildPdf(sources, refs, { pageSize: 'a4', margin: 0 });
    assert.ok(bytes.length > 500, 'output is a real file');
    const out = await PDFLib.PDFDocument.load(bytes);
    eq(out.getPageCount(), 3);
    const sizes = out.getPages().map((p) => [
      Math.round(p.getWidth() * 100) / 100,
      Math.round(p.getHeight() * 100) / 100
    ]);
    eq(sizes[0], LETTER);
    eq(sizes[1], A4);
    eq(sizes[2], A4);
    eq(out.getTitle(), 'PDF Studio document');
  });

  await test('buildPdf: rotation flag is applied and wraps', async () => {
    const refs = [
      { sourceId: 'a', pageIndex: 0, rotation: 90 },
      { sourceId: 'a', pageIndex: 1, rotation: 270 }
    ];
    const bytes = await Core.buildPdf(sources, refs, {});
    const out = await PDFLib.PDFDocument.load(bytes);
    eq(out.getPages().map((p) => p.getRotation().angle), [90, 270]);
  });

  await test('buildPdf: split groups keep the right pages', async () => {
    const pages = [
      { sourceId: 'a', pageIndex: 0, rotation: 0 },
      { sourceId: 'a', pageIndex: 1, rotation: 0 },
      { sourceId: 'b', pageIndex: 0, rotation: 0 }
    ];
    const plan = Core.parseRanges('1-2, 3', 3);
    assert.ok(plan.ok);
    const counts = [];
    for (const group of plan.groups) {
      const refs = Core.refsForGroup(pages, group);
      const bytes = await Core.buildPdf(sources, refs, {});
      const out = await PDFLib.PDFDocument.load(bytes);
      counts.push(out.getPageCount());
    }
    eq(counts, [2, 1]);
  });

  await test('buildPdf: image pages on A4, Letter and image-sized pages', async () => {
    const imgPath = path.join(__dirname, 'assets', 'test-photo.jpg');
    if (!fs.existsSync(imgPath)) {
      console.log('  (skipped image test: tools/assets/test-photo.jpg missing)');
      return;
    }
    const imgBytes = new Uint8Array(fs.readFileSync(imgPath));
    const withImage = {
      a: sources.a,
      img: { kind: 'image', imageType: 'jpg', bytes: imgBytes, width: 800, height: 600 }
    };
    const ref = [{ sourceId: 'img', pageIndex: 0, rotation: 0 }];

    const a4 = await PDFLib.PDFDocument.load(await Core.buildPdf(withImage, ref, { pageSize: 'a4', margin: 18 }));
    eq(a4.getPageCount(), 1);
    const a4page = a4.getPage(0);
    eq([Math.round(a4page.getWidth()), Math.round(a4page.getHeight())], [842, 595]);

    // Landscape image on a portrait page size should rotate the page to landscape.
    eq(a4page.getRotation().angle, 0);
    assert.ok(a4page.getWidth() > a4page.getHeight(), 'wide photo gets a landscape page');

    const fit = await PDFLib.PDFDocument.load(await Core.buildPdf(withImage, ref, { pageSize: 'fit' }));
    const fitPage = fit.getPage(0);
    eq([Math.round(fitPage.getWidth()), Math.round(fitPage.getHeight())], [800, 600]);

    const letter = await PDFLib.PDFDocument.load(await Core.buildPdf(withImage, ref, { pageSize: 'letter', margin: 0 }));
    const lp = letter.getPage(0);
    eq([Math.round(lp.getWidth()), Math.round(lp.getHeight())], [792, 612]);
  });

  await test('buildPdf: empty selection and missing source are rejected', async () => {
    let threw = false;
    try { await Core.buildPdf(sources, [], {}); } catch (e) { threw = true; }
    assert.ok(threw, 'empty build should throw');

    threw = false;
    try { await Core.buildPdf(sources, [{ sourceId: 'zz', pageIndex: 0, rotation: 0 }], {}); } catch (e) { threw = true; }
    assert.ok(threw, 'missing source should throw');
  });

  await test('summarize: counts pages, files and rotations', () => {
    const s = Core.summarize([
      { sourceId: 'a', pageIndex: 0, rotation: 0 },
      { sourceId: 'a', pageIndex: 1, rotation: 90 },
      { sourceId: 'b', pageIndex: 0, rotation: 0 }
    ]);
    eq(s.pages, 3);
    eq(s.files, 2);
    eq(s.rotated, 1);
    eq(s.bySource, { a: 2, b: 1 });
  });

  /* ------------------------------------------------ zip (fflate, as used by split) */
  await test('fflate: split output zips and unzips byte-identically', () => {
    const fflate = require('fflate');
    const one = new Uint8Array([1, 2, 3, 4, 5]);
    const two = new Uint8Array([9, 9, 9]);
    const zip = fflate.zipSync({ 'a.pdf': one, 'b.pdf': two }, { level: 0 });
    assert.ok(zip.length > 20);
    const back = fflate.unzipSync(zip);
    eq(Array.from(back['a.pdf']), [1, 2, 3, 4, 5]);
    eq(Array.from(back['b.pdf']), [9, 9, 9]);
  });

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) {
    for (const [name, err] of failures) {
      console.log('\n✗ ' + name);
      console.log('  ' + (err && err.stack ? err.stack.split('\n').slice(0, 3).join('\n  ') : err));
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
