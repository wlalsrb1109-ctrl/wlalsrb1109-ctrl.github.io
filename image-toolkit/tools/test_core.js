#!/usr/bin/env node
/**
 * test_core.js — unit tests for image-core.js (the pure maths behind the tool).
 *
 *   NODE_PATH=../testenv/node_modules node image-toolkit/tools/test_core.js
 */
'use strict';

const path = require('path');
const assert = require('assert');
const Core = require(path.join(__dirname, '..', 'assets', 'js', 'image-core.js'));

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failures.push([name, err]);
  }
}

function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); }

/* ------------------------------------------------ targetDimensions */
test('longest side: landscape photo to 1920', () => {
  eq(Core.targetDimensions(4032, 3024, { mode: 'longest', maxSide: 1920 }), { width: 1920, height: 1440, scaled: true });
});

test('longest side: portrait photo to 1280', () => {
  eq(Core.targetDimensions(3024, 4032, { mode: 'longest', maxSide: 1280 }), { width: 960, height: 1280, scaled: true });
});

test('longest side: never upscales', () => {
  eq(Core.targetDimensions(900, 600, { mode: 'longest', maxSide: 1920 }), { width: 900, height: 600, scaled: false });
});

test('longest side: 0 means original', () => {
  eq(Core.targetDimensions(4000, 3000, { mode: 'longest', maxSide: 0 }), { width: 4000, height: 3000, scaled: false });
});

test('longest side: square image', () => {
  eq(Core.targetDimensions(3000, 3000, { mode: 'longest', maxSide: 1000 }), { width: 1000, height: 1000, scaled: true });
});

test('exact: fits inside 1080x1080 without cropping', () => {
  eq(Core.targetDimensions(4032, 3024, { mode: 'exact', width: 1080, height: 1080 }), { width: 1080, height: 810, scaled: true });
});

test('exact: portrait fits inside a story frame', () => {
  eq(Core.targetDimensions(3024, 4032, { mode: 'exact', width: 1080, height: 1920 }), { width: 1080, height: 1440, scaled: true });
});

test('exact: does not upscale a small image', () => {
  eq(Core.targetDimensions(640, 480, { mode: 'exact', width: 1080, height: 1080 }), { width: 640, height: 480, scaled: false });
});

test('exact: missing box size leaves the image alone', () => {
  eq(Core.targetDimensions(640, 480, { mode: 'exact', width: 0, height: 0 }), { width: 640, height: 480, scaled: false });
});

test('exact: never returns a zero dimension', () => {
  const r = Core.targetDimensions(10000, 1, { mode: 'exact', width: 100, height: 100 });
  assert.ok(r.width >= 1 && r.height >= 1, JSON.stringify(r));
});

test('dimensions default to a safe object for nonsense input', () => {
  const r = Core.targetDimensions(0, 0, {});
  assert.ok(r.width >= 1 && r.height >= 1);
});

/* ------------------------------------------------ quality and bytes */
test('clampQuality: bounds and fallback', () => {
  eq(Core.clampQuality(0), 10);
  eq(Core.clampQuality(101), 100);
  eq(Core.clampQuality('75'), 75);
  eq(Core.clampQuality('abc'), 80);
  eq(Core.clampQuality(undefined), 80);
});

test('formatBytes: B, KB, MB, GB', () => {
  eq(Core.formatBytes(512), '512 B');
  eq(Core.formatBytes(2048), '2.00 KB');
  eq(Core.formatBytes(1536 * 1024), '1.50 MB');
  eq(Core.formatBytes(2.5 * 1024 * 1024 * 1024), '2.50 GB');
  eq(Core.formatBytes(null), '—');
});

/* ------------------------------------------------ formats and names */
test('detectFormat: mime and extension', () => {
  eq(Core.detectFormat('a.png', 'image/png'), 'png');
  eq(Core.detectFormat('a.webp', ''), 'webp');
  eq(Core.detectFormat('a.JPG', 'image/jpeg'), 'jpeg');
  eq(Core.detectFormat('IMG_0001.HEIC', ''), 'heic');
  eq(Core.detectFormat('photo.heif', ''), 'heic');
  eq(Core.detectFormat('photo', 'image/heic'), 'heic');
  eq(Core.detectFormat('mystery', ''), 'jpeg');
});

test('outputName: HEIC becomes jpg with the suffix', () => {
  eq(Core.outputName('IMG_1234.HEIC', { format: 'jpeg', suffix: '-compressed' }), 'IMG_1234-compressed.jpg');
});

test('outputName: keep uses the detected format', () => {
  eq(Core.outputName('logo.PNG', { format: 'keep', suffix: '-sm', detectedFormat: 'png' }), 'logo-sm.png');
  eq(Core.outputName('photo.jpeg', { format: 'keep', suffix: '', detectedFormat: 'jpeg' }), 'photo.jpg');
});

test('outputName: explicit conversion changes the extension', () => {
  eq(Core.outputName('shot.png', { format: 'webp', suffix: '-web' }), 'shot-web.webp');
  eq(Core.outputName('photo.jpg', { format: 'png', suffix: '' }), 'photo.png');
});

test('outputName: unsafe characters are removed', () => {
  eq(Core.outputName('my:photo?.jpg', { format: 'jpeg', suffix: '-' }), 'my-photo-.jpg');
  eq(Core.outputName('../../etc/passwd', { format: 'jpeg', suffix: '' }), 'etc-passwd.jpg');
});

test('outputName: empty name falls back to image', () => {
  eq(Core.outputName('   .jpg', { format: 'jpeg', suffix: '' }), 'image.jpg');
});

/* ------------------------------------------------ totals */
test('totals: before, after, saved percent, done count', () => {
  const t = Core.totals([
    { size: 4000000, out: { size: 500000 } },
    { size: 2000000, out: { size: 400000 } },
    { size: 1000000, status: 'error' }
  ]);
  eq(t.before, 7000000);
  eq(t.after, 900000);
  eq(t.done, 2);
  eq(t.failed, 1);
  eq(t.count, 3);
  eq(t.saved, 87);
});

test('totals: empty list is all zeros', () => {
  eq(Core.totals([]), { before: 0, after: 0, saved: 0, done: 0, failed: 0, count: 0 });
});

test('savingsPercent: guards zero and returns rounded percent', () => {
  eq(Core.savingsPercent(0, 0), 0);
  eq(Core.savingsPercent(1000, 250), 75);
  eq(Core.savingsPercent(1000, 1000), 0);
});

/* ------------------------------------------------ zip, as used by Download all */
test('fflate: a batch of images zips and unzips', () => {
  const fflate = require('fflate');
  const files = {};
  for (let i = 0; i < 5; i++) files['img-' + i + '.jpg'] = new Uint8Array([i, i, i, i]);
  const zip = fflate.zipSync(files, { level: 0 });
  const back = fflate.unzipSync(zip);
  eq(Object.keys(back).sort(), Object.keys(files).sort());
  eq(Array.from(back['img-3.jpg']), [3, 3, 3, 3]);
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  for (const [name, err] of failures) {
    console.log('\n✗ ' + name);
    console.log('  ' + (err && err.message ? err.message : err));
  }
  process.exit(1);
}
