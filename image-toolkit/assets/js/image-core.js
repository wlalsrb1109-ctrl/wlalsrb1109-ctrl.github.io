/*!
 * image-core.js — pure helpers for the image toolkit: target size maths, output
 * naming, quality limits and summary totals. No DOM and no canvas here, so the
 * same functions are unit-tested under Node (tools/test_core.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ImageCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIME = { jpeg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };
  var EXT = { jpeg: 'jpg', webp: 'webp', png: 'png' };

  function mimeFor(format) { return MIME[format] || 'image/jpeg'; }
  function extensionFor(format) { return EXT[format] || 'jpg'; }

  function clampQuality(value) {
    var q = parseInt(value, 10);
    if (!Number.isFinite(q)) q = 80;
    if (q < 10) q = 10;
    if (q > 100) q = 100;
    return q;
  }

  function formatBytes(bytes) {
    if (bytes === null || bytes === undefined || isNaN(bytes)) return '—';
    if (bytes < 1024) return Math.round(bytes) + ' B';
    var units = ['KB', 'MB', 'GB'];
    var v = bytes / 1024;
    var i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' ' + units[i];
  }

  /**
   * Work out the output pixel size.
   *
   *  mode 'longest': the longer side becomes maxSide (never upscales).
   *  mode 'exact'  : fit inside width × height keeping the aspect ratio
   *                  (never upscales, never crops).
   *  maxSide / width / height of 0 or empty means "leave it alone".
   */
  function targetDimensions(width, height, opts) {
    var o = opts || {};
    var w = Math.max(1, Math.round(width || 0));
    var h = Math.max(1, Math.round(height || 0));
    var mode = o.mode === 'exact' ? 'exact' : 'longest';
    var result = { width: w, height: h, scaled: false };

    if (mode === 'exact') {
      var bw = parseInt(o.width, 10);
      var bh = parseInt(o.height, 10);
      if (!bw || !bh || bw < 1 || bh < 1) return result;
      var scale = Math.min(bw / w, bh / h);
      if (scale >= 1) return result;
      result.width = Math.max(1, Math.round(w * scale));
      result.height = Math.max(1, Math.round(h * scale));
      result.scaled = true;
      return result;
    }

    var max = parseInt(o.maxSide, 10);
    if (!max || max < 1) return result;
    var longest = Math.max(w, h);
    if (longest <= max) return result;
    var k = max / longest;
    result.width = Math.max(1, Math.round(w * k));
    result.height = Math.max(1, Math.round(h * k));
    result.scaled = true;
    return result;
  }

  function sanitizeBase(name) {
    return String(name == null ? '' : name)
      .replace(/\.[A-Za-z0-9]{1,5}$/, '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
      .replace(/\s+/g, ' ')
      .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
      .slice(0, 70) || 'image';
  }

  /**
   * Name the output file. "keep" keeps the original extension unless the browser
   * had to re-encode (HEIC always becomes jpg).
   */
  function outputName(originalName, opts) {
    var o = opts || {};
    var base = sanitizeBase(originalName);
    var format = o.format && o.format !== 'keep' ? o.format : (o.detectedFormat || 'jpeg');
    var suffix = typeof o.suffix === 'string' ? o.suffix.replace(/[\\/:*?"<>|]+/g, '') : '';
    return base + suffix + '.' + extensionFor(format);
  }

  function detectFormat(name, type) {
    var mime = String(type || '').toLowerCase();
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/jpeg') return 'jpeg';
    var ext = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    if (ext) {
      if (ext[1] === 'png') return 'png';
      if (ext[1] === 'webp') return 'webp';
      if (ext[1] === 'jpg' || ext[1] === 'jpeg') return 'jpeg';
      if (ext[1] === 'heic' || ext[1] === 'heif') return 'heic';
      if (ext[1] === 'avif') return 'avif';
      if (ext[1] === 'gif') return 'gif';
      if (ext[1] === 'bmp') return 'bmp';
    }
    return mime.indexOf('heic') >= 0 || mime.indexOf('heif') >= 0 ? 'heic' : 'jpeg';
  }

  function isHeic(fmt) { return fmt === 'heic'; }

  /** Total before/after for the summary strip. */
  function totals(items) {
    var before = 0;
    var after = 0;
    var done = 0;
    var failed = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      before += it.size || 0;
      if (it.out && it.out.size) { after += it.out.size; done++; }
      else if (it.status === 'error') { failed++; }
    }
    var saved = before > 0 && done > 0 ? Math.max(0, Math.round((1 - after / before) * 100)) : 0;
    return { before: before, after: after, saved: saved, done: done, failed: failed, count: items.length };
  }

  function savingsPercent(before, after) {
    if (!before || !after) return 0;
    return Math.round((1 - after / before) * 100);
  }

  return {
    mimeFor: mimeFor,
    extensionFor: extensionFor,
    clampQuality: clampQuality,
    formatBytes: formatBytes,
    targetDimensions: targetDimensions,
    sanitizeBase: sanitizeBase,
    outputName: outputName,
    detectFormat: detectFormat,
    isHeic: isHeic,
    totals: totals,
    savingsPercent: savingsPercent
  };
});
