/*!
 * pdf-core.js — page model, range parsing and PDF assembly for PDF Studio.
 *
 * Everything in this file is pure or takes pdf-lib as an argument, so it runs
 * unchanged in the browser (window.PDFCore) and under Node in tools/test_core.js.
 * The same code path that the tests exercise is the one that builds the file the
 * visitor downloads.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('pdf-lib'));
  } else {
    root.PDFCore = factory(root.PDFLib);
  }
})(typeof self !== 'undefined' ? self : this, function (PDFLib) {
  'use strict';

  var A4 = [595.28, 841.89];
  var LETTER = [612, 792];

  /* ------------------------------------------------------------------ *
   * Page ranges
   * ------------------------------------------------------------------ */

  /**
   * Parse a human page-range string against a page count.
   *
   *   "1-3, 5"      → three groups: 1–3, 5
   *   "4-"          → 4 to the end
   *   "-2"          → 1 to 2
   *   "all"         → every page
   *
   * Each comma-separated part becomes one output group, which is what "split
   * this PDF into 1-3 and 5" means to a person. Returns
   * {ok:true, groups:[{label, pages:[1-based…]}], pageTotal} or
   * {ok:false, error:"…"} with a sentence that can be shown as-is.
   */
  function parseRanges(input, total) {
    if (!Number.isInteger(total) || total < 1) {
      return { ok: false, error: 'There are no pages to split yet.' };
    }
    var raw = String(input == null ? '' : input).trim();
    if (!raw) return { ok: false, error: 'Enter page numbers, for example 1-3, 5.' };
    if (/^all$/i.test(raw)) raw = '1-' + total;

    var parts = raw.split(/[,;]+/);
    var groups = [];
    var seenError = null;

    for (var i = 0; i < parts.length; i++) {
      var token = parts[i].trim();
      if (!token) continue;
      var m;
      var start, end;

      if ((m = /^(\d+)$/.exec(token))) {
        start = end = parseInt(m[1], 10);
      } else if ((m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(token))) {
        start = parseInt(m[1], 10);
        end = parseInt(m[2], 10);
        if (start > end) { var t = start; start = end; end = t; }
      } else if ((m = /^(\d+)\s*[-–]\s*$/.exec(token))) {
        start = parseInt(m[1], 10);
        end = total;
      } else if ((m = /^[-–]\s*(\d+)$/.exec(token))) {
        start = 1;
        end = parseInt(m[1], 10);
      } else {
        return { ok: false, error: '“' + token + '” is not a page number or range.' };
      }

      if (start < 1 || end < 1) {
        return { ok: false, error: 'Page numbers start at 1.' };
      }
      if (end > total) {
        return { ok: false, error: 'Page ' + end + ' is outside this document (1–' + total + ' pages).' };
      }

      var pages = [];
      for (var p = start; p <= end; p++) pages.push(p);
      groups.push({
        label: start === end ? 'page ' + start : 'pages ' + start + '–' + end,
        pages: pages,
        start: start,
        end: end
      });
    }

    if (!groups.length) {
      return { ok: false, error: 'Enter page numbers, for example 1-3, 5.' };
    }
    return { ok: true, groups: groups, pageTotal: total, error: seenError };
  }

  /** Split every `size` pages: 10 pages in chunks of 4 → 4,4,2. */
  function chunkPages(total, size) {
    if (!Number.isInteger(total) || total < 1) return { ok: false, error: 'There are no pages to split yet.' };
    var n = parseInt(size, 10);
    if (!Number.isInteger(n) || n < 1) return { ok: false, error: 'Pages per file must be 1 or more.' };
    if (n > total) n = total;
    var groups = [];
    for (var start = 1; start <= total; start += n) {
      var end = Math.min(start + n - 1, total);
      var pages = [];
      for (var p = start; p <= end; p++) pages.push(p);
      groups.push({
        label: start === end ? 'page ' + start : 'pages ' + start + '–' + end,
        pages: pages,
        start: start,
        end: end
      });
    }
    return { ok: true, groups: groups, pageTotal: total };
  }

  /** One group per page: the "split into separate pages" preset. */
  function splitEveryPage(total) {
    return chunkPages(total, 1);
  }

  /* ------------------------------------------------------------------ *
   * Page references
   * ------------------------------------------------------------------ */

  /**
   * Rotate a page reference. Rotation is kept on the reference rather than on
   * the source document, so "rotate" is reversible by rotating back and never
   * mutates the file the visitor dropped in.
   */
  function rotateRef(ref, delta) {
    var next = ((ref.rotation || 0) + (delta || 0)) % 360;
    if (next < 0) next += 360;
    return { sourceId: ref.sourceId, pageIndex: ref.pageIndex, rotation: next };
  }

  /** Move an array item; returns a new array. Used by drag-reorder and buttons. */
  function moveItem(list, from, to) {
    var copy = list.slice();
    if (from < 0 || from >= copy.length) return copy;
    if (to < 0 || to >= copy.length) return copy;
    var item = copy.splice(from, 1)[0];
    copy.splice(to, 0, item);
    return copy;
  }

  function pageCountOf(sources, refs) {
    return refs.length;
  }

  /* ------------------------------------------------------------------ *
   * File names
   * ------------------------------------------------------------------ */

  function sanitizeFilename(name, fallback) {
    var base = String(name == null ? '' : name)
      .replace(/\.(pdf|zip)$/i, '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
      .replace(/\s+/g, ' ')
      .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
      .slice(0, 80);
    return base || (fallback || 'document');
  }

  /** Make a name unique inside a ZIP by appending -2, -3 … before the extension. */
  function uniqueName(name, used) {
    var ext = '';
    var dot = name.lastIndexOf('.');
    var stem = name;
    if (dot > 0) { ext = name.slice(dot); stem = name.slice(0, dot); }
    var candidate = name;
    var n = 2;
    while (used && used[candidate.toLowerCase()]) {
      candidate = stem + '-' + n + ext;
      n++;
    }
    if (used) used[candidate.toLowerCase()] = true;
    return candidate;
  }

  function groupFileName(base, group, single) {
    if (single) return base + '.pdf';
    var tag = group.start === group.end ? 'p' + group.start : 'p' + group.start + '-' + group.end;
    return base + '-' + tag + '.pdf';
  }

  /* ------------------------------------------------------------------ *
   * Assembly
   * ------------------------------------------------------------------ */

  /**
   * Build one PDF from an ordered list of page references.
   *
   * sources: { [id]: { kind:'pdf', doc: PDFDocument }
   *                  | { kind:'image', bytes:Uint8Array, imageType:'png'|'jpg',
   *                      width:int, height:int } }
   * refs:    [{ sourceId, pageIndex, rotation }]  (pageIndex is 0-based)
   * options: { pageSize:'a4'|'letter'|'fit', margin:number, orientation:'auto'|'portrait'|'landscape',
   *            title:string }
   */
  async function buildPdf(sources, refs, options) {
    var opts = options || {};
    var out = await PDFLib.PDFDocument.create();
    var pageSize = opts.pageSize || 'a4';
    var margin = Number.isFinite(opts.margin) ? Math.max(0, opts.margin) : 0;
    var orientation = opts.orientation || 'auto';

    for (var i = 0; i < refs.length; i++) {
      var ref = refs[i];
      var src = sources[ref.sourceId];
      if (!src) throw new Error('A page refers to a file that is no longer loaded.');

      if (src.kind === 'pdf') {
        var copied = await out.copyPages(src.doc, [ref.pageIndex]);
        var page = copied[0];
        if (ref.rotation) {
          var current = page.getRotation().angle || 0;
          var next = ((current + ref.rotation) % 360 + 360) % 360;
          page.setRotation(PDFLib.degrees(next));
        }
        out.addPage(page);
      } else {
        var image = src.imageType === 'png'
          ? await out.embedPng(src.bytes)
          : await out.embedJpg(src.bytes);

        var width, height;
        if (pageSize === 'fit') {
          width = image.width;
          height = image.height;
        } else {
          var base = pageSize === 'letter' ? LETTER : A4;
          var landscape = orientation === 'landscape' ||
            (orientation === 'auto' && image.width > image.height);
          width = landscape ? base[1] : base[0];
          height = landscape ? base[0] : base[1];
        }

        var newPage = out.addPage([width, height]);
        var box = margin;
        if (pageSize === 'fit') box = 0;
        var availW = Math.max(1, width - box * 2);
        var availH = Math.max(1, height - box * 2);
        var scale = Math.min(availW / image.width, availH / image.height);
        var drawW = image.width * scale;
        var drawH = image.height * scale;
        newPage.drawImage(image, {
          x: (width - drawW) / 2,
          y: (height - drawH) / 2,
          width: drawW,
          height: drawH
        });
      }
    }

    if (out.getPageCount() === 0) throw new Error('There are no pages selected.');

    out.setTitle(opts.title || 'PDF Studio document');
    out.setSubject('Created in the browser with PDF Studio');
    out.setCreator('PDF Studio (wlalsrb1109-ctrl.github.io)');
    out.setProducer('PDF Studio — client-side, no upload');
    out.setCreationDate(new Date());
    out.setModificationDate(new Date());

    return await out.save({ useObjectStreams: true });
  }

  /** Turn the order of a flat page list into refs for buildPdf. */
  function refsForGroup(pages, group) {
    var out = [];
    for (var i = 0; i < group.pages.length; i++) {
      var ref = pages[group.pages[i] - 1];
      if (ref) out.push(ref);
    }
    return out;
  }

  function summarize(refs) {
    var counts = {};
    var rotated = 0;
    for (var i = 0; i < refs.length; i++) {
      var id = refs[i].sourceId;
      counts[id] = (counts[id] || 0) + 1;
      if (refs[i].rotation) rotated++;
    }
    return { pages: refs.length, files: Object.keys(counts).length, rotated: rotated, bySource: counts };
  }

  return {
    A4: A4,
    LETTER: LETTER,
    parseRanges: parseRanges,
    chunkPages: chunkPages,
    splitEveryPage: splitEveryPage,
    rotateRef: rotateRef,
    moveItem: moveItem,
    pageCountOf: pageCountOf,
    sanitizeFilename: sanitizeFilename,
    uniqueName: uniqueName,
    groupFileName: groupFileName,
    buildPdf: buildPdf,
    refsForGroup: refsForGroup,
    summarize: summarize
  };
});
