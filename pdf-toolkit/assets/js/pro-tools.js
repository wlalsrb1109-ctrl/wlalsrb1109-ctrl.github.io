/*!
 * pro-tools.js — PDF Studio Pro: the licence UI wiring and the first four Pro
 * tools (compress, page numbers/header/footer, PDF → images, batch).
 *
 * Everything runs inside the tab with pdf-lib, pdf.js and fflate — the same
 * libraries the free tool already loads. No document is ever uploaded; the
 * only network request this file makes is the licence check to api.polar.sh.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ProTools = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var HOUR_MS = 3600 * 1000;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function hasDocument() { return typeof document !== 'undefined' && !!document.createElement; }

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return '—';
    if (bytes < 1024) return bytes + ' B';
    var units = ['KB', 'MB', 'GB'];
    var v = bytes / 1024;
    var i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + ' ' + units[i];
  }

  function baseName(name) {
    return String(name || 'document').replace(/\.[^.]+$/, '');
  }

  function clampInt(value, min, max, fallback) {
    var n = parseInt(value, 10);
    if (!Number.isFinite(n)) n = fallback;
    return Math.max(min, Math.min(max, n));
  }

  function readBytes(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(new Uint8Array(reader.result)); };
      reader.onerror = function () { reject(new Error('Could not read ' + (file && file.name ? file.name : 'the file'))); };
      reader.readAsArrayBuffer(file);
    });
  }

  function browserDownload(bytes, name, mime) {
    var blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return blob.size;
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode the page as an image.'));
      }, type, quality);
    });
  }

  function newCanvas(width, height) {
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
  }

  function loadPdfjs(bytes) {
    var pdfjs = root.pdfjsLib;
    if (!pdfjs) throw new Error('pdf.js did not load — reload the page.');
    return pdfjs.getDocument({
      data: bytes.slice(0),
      disableAutoFetch: true,
      disableStream: true,
      isEvalSupported: false
    }).promise;
  }

  /* ------------------------------------------------------------------ *
   * Compress: rasterise each page to JPEG and rebuild the PDF
   * ------------------------------------------------------------------ */

  function compressOptions(opts) {
    opts = opts || {};
    return {
      quality: clampInt(opts.quality, 40, 90, 70),
      dpi: clampInt(opts.dpi, 72, 300, 150)
    };
  }

  async function compressPdf(bytes, opts, onProgress) {
    var PDFLib = root.PDFLib;
    if (!PDFLib) throw new Error('pdf-lib did not load — reload the page.');
    opts = opts || {};
    var o = compressOptions(opts);

    var pdfjsDoc = await loadPdfjs(bytes);
    var out = await PDFLib.PDFDocument.create();
    var count = pdfjsDoc.numPages;

    for (var i = 1; i <= count; i++) {
      if (onProgress) onProgress(i - 1, count, 'Re-encoding page ' + i + ' of ' + count + '…');
      var page = await pdfjsDoc.getPage(i);
      var base = page.getViewport({ scale: 1 });
      var viewport = page.getViewport({ scale: o.dpi / 72 });
      var canvas = newCanvas(viewport.width, viewport.height);
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: viewport, background: '#ffffff' }).promise;
      var blob = await canvasToBlob(canvas, 'image/jpeg', o.quality / 100);
      var jpg = new Uint8Array(await blob.arrayBuffer());
      var image = await out.embedJpg(jpg);
      var newPage = out.addPage([base.width, base.height]);
      newPage.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
      canvas.width = 0;
      canvas.height = 0;
    }
    try { pdfjsDoc.destroy(); } catch (e) {}

    out.setTitle(opts.title || 'PDF Studio compressed');
    out.setCreator('PDF Studio Pro (wlalsrb1109-ctrl.github.io)');
    out.setProducer('PDF Studio Pro — client-side, no upload');
    out.setCreationDate(new Date());
    out.setModificationDate(new Date());
    var result = await out.save({ useObjectStreams: true });
    if (onProgress) onProgress(count, count, 'Saving…');
    return { bytes: result, before: bytes.length, after: result.length, pages: count, quality: o.quality, dpi: o.dpi };
  }

  /* ------------------------------------------------------------------ *
   * Page numbers, headers and footers
   * ------------------------------------------------------------------ */

  function formatLabel(template, vars) {
    vars = vars || {};
    return String(template == null ? '' : template)
      .replace(/\{page\}/gi, vars.page == null ? '' : String(vars.page))
      .replace(/\{total\}/gi, vars.total == null ? '' : String(vars.total))
      .replace(/\{name\}/gi, vars.name == null ? '' : String(vars.name))
      .replace(/\{date\}/gi, vars.date == null ? '' : String(vars.date));
  }

  /** Baseline anchor in *display* coordinates (after the viewer's page rotation). */
  function anchorFor(align, vertical, margin, size, textWidth, displayW, displayH) {
    var xD;
    if (align === 'left') xD = margin;
    else if (align === 'right') xD = displayW - margin - textWidth;
    else xD = (displayW - textWidth) / 2;
    var yD = vertical === 'top' ? displayH - margin - size : margin;
    return { x: Math.max(0, xD), y: Math.max(0, yD) };
  }

  /** Map a display point back into the unrotated page space for rotation 0/90/180/270. */
  function toPagePoint(rotation, W, H, xD, yD) {
    var rot = ((Number(rotation) || 0) % 360 + 360) % 360;
    if (rot === 90) return { x: W - yD, y: xD };
    if (rot === 180) return { x: W - xD, y: H - yD };
    if (rot === 270) return { x: yD, y: H - xD };
    return { x: xD, y: yD };
  }

  function drawRunningText(page, text, opts) {
    var PDFLib = root.PDFLib;
    var W = page.getWidth();
    var H = page.getHeight();
    var rot = ((page.getRotation().angle % 360) + 360) % 360;
    var displayW = (rot === 90 || rot === 270) ? H : W;
    var displayH = (rot === 90 || rot === 270) ? W : H;
    var textWidth = opts.font.widthOfTextAtSize(text, opts.size);
    var a = anchorFor(opts.align, opts.vertical, opts.margin, opts.size, textWidth, displayW, displayH);
    var p = toPagePoint(rot, W, H, a.x, a.y);
    page.drawText(text, {
      x: p.x,
      y: p.y,
      size: opts.size,
      font: opts.font,
      color: opts.color,
      rotate: PDFLib.degrees(rot)
    });
  }

  async function addPageNumbers(bytes, opts, onProgress) {
    var PDFLib = root.PDFLib;
    if (!PDFLib) throw new Error('pdf-lib did not load — reload the page.');
    opts = opts || {};
    var doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
    var pages = doc.getPages();
    var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    var size = clampInt(opts.size, 6, 24, 10);
    var margin = clampInt(opts.margin, 8, 120, 28);
    var start = parseInt(opts.start, 10);
    if (!Number.isFinite(start)) start = 1;
    var skipFirst = !!opts.skipFirst;
    var template = opts.template == null || opts.template === '' ? 'Page {page} of {total}' : String(opts.template);
    var total = start + pages.length - 1;
    var date = opts.date || new Date().toISOString().slice(0, 10);
    var name = opts.name || 'document';
    var align = opts.align === 'left' || opts.align === 'right' ? opts.align : 'center';
    var vertical = opts.vertical === 'top' ? 'top' : 'bottom';
    var color = PDFLib.rgb(0.25, 0.28, 0.33);

    for (var i = 0; i < pages.length; i++) {
      if (skipFirst && i === 0) continue;
      var text = formatLabel(template, { page: start + i, total: total, name: name, date: date });
      if (!text) continue;
      drawRunningText(pages[i], text, {
        size: size, font: font, margin: margin, align: align, vertical: vertical, color: color
      });
      if (onProgress) onProgress(i + 1, pages.length, 'Numbering page ' + (i + 1) + ' of ' + pages.length + '…');
    }
    doc.setProducer('PDF Studio Pro — client-side, no upload');
    doc.setModificationDate(new Date());
    var result = await doc.save({ useObjectStreams: true });
    return { bytes: result, pages: pages.length, first: start, last: total };
  }

  /* ------------------------------------------------------------------ *
   * PDF → images (JPG / PNG)
   * ------------------------------------------------------------------ */

  function imagePageList(rangeText, total) {
    var Core = root.PDFCore;
    var raw = String(rangeText == null ? '' : rangeText).trim();
    if (!raw || /^all$/i.test(raw)) {
      var all = [];
      for (var p = 1; p <= total; p++) all.push(p);
      return { ok: true, pages: all };
    }
    if (!Core) return { ok: false, error: 'Page ranges are unavailable.', pages: [] };
    var plan = Core.parseRanges(raw, total);
    if (!plan.ok) return { ok: false, error: plan.error, pages: [] };
    var pages = [];
    plan.groups.forEach(function (g) {
      g.pages.forEach(function (p) { if (pages.indexOf(p) === -1) pages.push(p); });
    });
    return { ok: true, pages: pages };
  }

  async function pdfToImages(bytes, opts, onProgress) {
    if (!root.fflate) throw new Error('fflate did not load — reload the page.');
    opts = opts || {};
    var format = opts.format === 'png' ? 'png' : 'jpg';
    var dpi = clampInt(opts.dpi, 72, 300, 150);
    var name = opts.name || 'document';

    var pdfjsDoc = await loadPdfjs(bytes);
    var total = pdfjsDoc.numPages;
    var plan = imagePageList(opts.range, total);
    if (!plan.ok) {
      try { pdfjsDoc.destroy(); } catch (e) {}
      throw new Error(plan.error);
    }
    if (!plan.pages.length) {
      try { pdfjsDoc.destroy(); } catch (e) {}
      throw new Error('Choose at least one page.');
    }

    var files = [];
    var padLen = String(total).length;
    for (var i = 0; i < plan.pages.length; i++) {
      var n = plan.pages[i];
      if (onProgress) onProgress(i, plan.pages.length, 'Rendering page ' + n + ' (' + (i + 1) + ' of ' + plan.pages.length + ')…');
      var page = await pdfjsDoc.getPage(n);
      var viewport = page.getViewport({ scale: dpi / 72 });
      var canvas = newCanvas(viewport.width, viewport.height);
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: viewport, background: '#ffffff' }).promise;
      var blob = await canvasToBlob(canvas, format === 'png' ? 'image/png' : 'image/jpeg', format === 'png' ? undefined : 0.92);
      var data = new Uint8Array(await blob.arrayBuffer());
      var pad = String(n);
      while (pad.length < padLen) pad = '0' + pad;
      files.push({ name: name + '-page-' + pad + '.' + format, bytes: data, page: n });
      canvas.width = 0;
      canvas.height = 0;
    }
    try { pdfjsDoc.destroy(); } catch (e) {}

    if (files.length === 1) {
      return { files: files, single: files[0], zip: null, total: total };
    }
    var entries = {};
    files.forEach(function (f) { entries[f.name] = f.bytes; });
    var zipBytes = root.fflate.zipSync(entries, { level: 0 });
    return {
      files: files,
      single: null,
      zip: { name: name + '-' + format + '-pages.zip', bytes: zipBytes },
      total: total
    };
  }

  /* ------------------------------------------------------------------ *
   * Batch: one job over several PDFs → one ZIP
   * ------------------------------------------------------------------ */

  async function runBatch(fileList, opts, onProgress) {
    if (!root.fflate) throw new Error('fflate did not load — reload the page.');
    opts = opts || {};
    var job = opts.job === 'number' ? 'number' : 'compress';
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) throw new Error('Choose one or more PDF files.');
    var entries = {};
    var report = [];
    var used = {};

    function uniqueInZip(name) {
      var candidate = name;
      var n = 2;
      var dot = name.lastIndexOf('.');
      var stem = dot > 0 ? name.slice(0, dot) : name;
      var ext = dot > 0 ? name.slice(dot) : '';
      while (used[candidate.toLowerCase()]) { candidate = stem + '-' + n + ext; n++; }
      used[candidate.toLowerCase()] = true;
      return candidate;
    }

    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      var base = baseName(file.name);
      if (onProgress) onProgress(i, files.length, (job === 'compress' ? 'Compressing ' : 'Numbering ') + file.name + ' (' + (i + 1) + ' of ' + files.length + ')…');
      try {
        var bytes = await readBytes(file);
        var outBytes;
        var before = bytes.length;
        if (job === 'compress') {
          var c = await compressPdf(bytes, {
            quality: opts.quality, dpi: opts.dpi, title: base + ' (compressed)'
          });
          outBytes = c.bytes;
          entries[uniqueInZip(base + '-compressed.pdf')] = outBytes;
        } else {
          var numbered = await addPageNumbers(bytes, {
            template: opts.template, start: opts.start, align: opts.align, vertical: opts.vertical,
            size: opts.size, margin: opts.margin, skipFirst: opts.skipFirst, name: base
          });
          outBytes = numbered.bytes;
          entries[uniqueInZip(base + '-numbered.pdf')] = outBytes;
        }
        report.push({ name: file.name, ok: true, before: before, after: outBytes.length });
      } catch (err) {
        report.push({ name: file.name, ok: false, error: (err && err.message) || String(err) });
      }
    }
    if (onProgress) onProgress(files.length, files.length, 'Packing the ZIP…');
    var zipBytes = root.fflate.zipSync(entries, { level: 0 });
    var zipName = 'pdf-studio-batch-' + job + '.zip';
    return { name: zipName, bytes: zipBytes, report: report, job: job, count: report.filter(function (r) { return r.ok; }).length };
  }

  /* ================================================================== *
   * Browser side: licence UI, unlock panel, Pro tool panel
   * ================================================================== */

  var manager = null;
  var cfg = null;
  var currentTool = null;
  var pendingTool = null;
  var proResultUrl = null;

  function stateLabel(s) {
    switch (s.status) {
      case 'unconfigured': return 'Coming soon';
      case 'checking': return 'Checking…';
      case 'pro': return 'Pro ✓';
      case 'offline': return 'Pro (offline)';
      case 'expired': return 'Pro expired';
      case 'error': return "Couldn't verify";
      default: return 'Free';
    }
  }

  function applyStaticLinks() {
    var configured = !!(root.ProLicense && root.ProLicense.isConfigured(cfg));
    $$('[data-polar-checkout]').forEach(function (a) {
      var which = a.getAttribute('data-polar-checkout');
      var href = which === 'yearly' ? (cfg && cfg.checkoutYearly) : (cfg && cfg.checkoutMonthly);
      if (configured && href) a.href = href;
      else a.hidden = true;
    });
    $$('[data-polar-portal]').forEach(function (a) {
      if (configured && cfg.portalUrl) a.href = cfg.portalUrl;
    });
  }

  function renderState(s) {
    var docEl = document.documentElement;
    docEl.classList.toggle('is-pro', !!s.pro);
    docEl.classList.toggle('is-pro-offline', s.status === 'offline');

    $$('[data-pro-state-label]').forEach(function (el) { el.textContent = stateLabel(s); });
    $$('[data-pro-state-message]').forEach(function (el) { el.textContent = s.message || ''; });

    var nav = document.getElementById('navPro');
    if (nav && nav.hasAttribute('data-pro-nav')) {
      nav.textContent = s.pro ? 'Pro ✓' : 'Pro';
      nav.classList.toggle('is-pro-active', !!s.pro);
    }

    $$('[data-license-status]').forEach(function (el) {
      el.textContent = s.message || '';
      var bad = s.status === 'expired' || s.status === 'error' ||
        (s.status === 'free' && s.message && s.message !== root.ProLicense.MESSAGES.free);
      el.classList.toggle('is-ok', !!s.pro);
      el.classList.toggle('is-error', !s.pro && bad);
    });
    $$('[data-license-device]').forEach(function (el) { el.textContent = s.deviceLabel || 'This device'; });
    $$('[data-license-key-mask]').forEach(function (el) { el.textContent = s.maskedKey || ''; });
    $$('[data-license-signout]').forEach(function (el) { el.hidden = !s.pro; });
    $$('[data-pro-only]').forEach(function (el) { el.hidden = !s.pro; });
    $$('[data-free-only]').forEach(function (el) { el.hidden = !!s.pro; });

    $$('[data-pro-banner]').forEach(function (el) {
      if (s.status === 'offline') {
        var hours = Math.max(1, Math.ceil(s.offlineRemainingMs / HOUR_MS));
        el.textContent = "Couldn't check your licence — Pro stays on for another " + hours + ' ' + (hours === 1 ? 'hour' : 'hours') + '.';
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });

    $$('[data-pro-problem]').forEach(function (el) {
      el.hidden = !(s.status === 'expired' || s.status === 'error');
    });

    var locked = !s.pro;
    $$('.pro-tool-card').forEach(function (card) {
      card.classList.toggle('is-locked', locked);
      card.setAttribute('aria-disabled', locked ? 'true' : 'false');
    });
    var lockedNote = document.getElementById('proLockedNote');
    if (lockedNote) lockedNote.hidden = !locked;

    if (s.pro) {
      closeUnlock();
      if (pendingTool) {
        var t = pendingTool;
        pendingTool = null;
        selectTool(t);
      }
    } else if (currentTool) {
      // Licence lapsed or was signed out: lock the tool panel again.
      currentTool = null;
      var work = document.getElementById('proWork');
      if (work) work.hidden = true;
    }
  }

  /* ---------------- unlock panel (index.html) ---------------- */

  function openUnlock() {
    var panel = document.getElementById('unlockPanel');
    if (!panel) { location.href = 'pro.html#licence'; return; }
    panel.hidden = false;
    document.documentElement.classList.add('modal-open');
    var input = panel.querySelector('[data-license-key]');
    if (input) setTimeout(function () { input.focus(); }, 30);
  }

  function closeUnlock() {
    var panel = document.getElementById('unlockPanel');
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.documentElement.classList.remove('modal-open');
  }

  /* ---------------- Pro tool panel ---------------- */

  function selectTool(id) {
    currentTool = id;
    var work = document.getElementById('proWork');
    if (!work) return;
    work.hidden = false;
    $$('[data-pro-panel]', work).forEach(function (p) { p.hidden = p.getAttribute('data-pro-panel') !== id; });
    $$('.pro-tool-card').forEach(function (c) {
      c.classList.toggle('is-selected', c.getAttribute('data-pro-tool') === id);
    });
    try { work.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  function showProError(title, detail) {
    var box = document.getElementById('proError');
    if (!box) return;
    box.hidden = false;
    box.textContent = '';
    var strong = document.createElement('strong');
    strong.textContent = title;
    box.appendChild(strong);
    if (detail) {
      var span = document.createElement('span');
      span.textContent = detail;
      box.appendChild(span);
    }
  }

  function clearProError() {
    var box = document.getElementById('proError');
    if (box) { box.hidden = true; box.textContent = ''; }
  }

  function showProResult(name, bytes, mime, meta) {
    var card = document.getElementById('proResult');
    if (!card) return;
    if (proResultUrl) { URL.revokeObjectURL(proResultUrl); proResultUrl = null; }
    var blob = new Blob([bytes], { type: mime });
    proResultUrl = URL.createObjectURL(blob);
    document.getElementById('proResultName').textContent = name;
    document.getElementById('proResultMeta').textContent = meta + ' · ' + formatBytes(blob.size) + ' · built on this device';
    var btn = document.getElementById('proResultDownload');
    btn.onclick = function () {
      var a = document.createElement('a');
      a.href = proResultUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };
    card.hidden = false;
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function setProBusy(btn, label, busy) {
    if (!btn) return;
    if (busy) {
      btn.dataset.label = btn.textContent;
      btn.textContent = label || 'Working…';
      btn.disabled = true;
    } else {
      btn.textContent = btn.dataset.label || btn.textContent;
      btn.disabled = false;
    }
  }

  function reportLines(container, rows, job) {
    container.hidden = false;
    container.innerHTML = '';
    var list = document.createElement('ul');
    list.className = 'batch-report';
    rows.forEach(function (r) {
      var li = document.createElement('li');
      if (r.ok) {
        if (job === 'compress') {
          var pct = r.before > 0 ? Math.round((1 - r.after / r.before) * 100) : 0;
          li.textContent = r.name + ' — ' + formatBytes(r.before) + ' → ' + formatBytes(r.after) + ' (' + (pct >= 0 ? '−' : '+') + Math.abs(pct) + '%)';
        } else {
          li.textContent = r.name + ' — ' + formatBytes(r.after);
        }
      } else {
        li.className = 'is-error';
        li.textContent = r.name + ' — ' + (r.error || 'could not be processed');
      }
      list.appendChild(li);
    });
    container.appendChild(list);
  }

  function progressFn(statusEl) {
    return function (done, total, label) {
      if (!statusEl) return;
      statusEl.hidden = false;
      statusEl.textContent = label || (done + ' / ' + total);
    };
  }

  function wireTools() {
    var pane = document.getElementById('proPane');
    if (!pane) return;

    var openBtn = document.getElementById('unlockOpenBtn');
    if (openBtn) openBtn.addEventListener('click', openUnlock);

    $$('.pro-tool-card', pane).forEach(function (card) {
      card.addEventListener('click', function () {
        var id = card.getAttribute('data-pro-tool');
        if (!manager || !manager.getState().pro) {
          pendingTool = id;
          openUnlock();
          return;
        }
        selectTool(id);
      });
    });

    /* ---- compress ---- */
    var cFile = document.getElementById('compressFile');
    var cRun = document.getElementById('compressRun');
    var cInfo = document.getElementById('compressFilesInfo');
    var cStatus = document.getElementById('compressStatus');
    if (cFile && cRun) {
      cFile.addEventListener('change', function () {
        var f = cFile.files && cFile.files[0];
        cRun.disabled = !f;
        if (cInfo) cInfo.textContent = f ? f.name + ' · ' + formatBytes(f.size) : '';
        var res = document.getElementById('compressResult');
        if (res) res.hidden = true;
      });
      cRun.addEventListener('click', async function () {
        var f = cFile.files && cFile.files[0];
        if (!f) return;
        clearProError();
        setProBusy(cRun, 'Compressing…', true);
        try {
          var bytes = await readBytes(f);
          var out = await compressPdf(bytes, {
            quality: document.getElementById('compressQuality').value,
            dpi: document.getElementById('compressDpi').value,
            title: baseName(f.name) + ' (compressed)'
          }, progressFn(cStatus));
          var name = baseName(f.name) + '-compressed.pdf';
          browserDownload(out.bytes, name, 'application/pdf');
          var pct = out.before > 0 ? Math.round((1 - out.after / out.before) * 100) : 0;
          var resBox = document.getElementById('compressResult');
          resBox.hidden = false;
          resBox.textContent = (pct > 0
            ? 'Smaller: ' + formatBytes(out.before) + ' → ' + formatBytes(out.after) + ' (−' + pct + '%).'
            : 'Not smaller: ' + formatBytes(out.before) + ' → ' + formatBytes(out.after) + '. The original file is unchanged — keep it instead.')
            + ' ' + out.pages + ' ' + (out.pages === 1 ? 'page' : 'pages') + ', ' + out.dpi + ' DPI, quality ' + out.quality + '.';
          showProResult(name, out.bytes, 'application/pdf', out.pages + (out.pages === 1 ? ' page' : ' pages') + ' compressed');
        } catch (err) {
          showProError('Could not compress the PDF', (err && err.message) || String(err));
        } finally {
          if (cStatus) cStatus.hidden = true;
          setProBusy(cRun, '', false);
        }
      });
    }

    /* ---- page numbers ---- */
    var nFile = document.getElementById('numberFile');
    var nRun = document.getElementById('numberRun');
    var nInfo = document.getElementById('numberFilesInfo');
    var nStatus = document.getElementById('numberStatus');
    if (nFile && nRun) {
      nFile.addEventListener('change', function () {
        var f = nFile.files && nFile.files[0];
        nRun.disabled = !f;
        if (nInfo) nInfo.textContent = f ? f.name + ' · ' + formatBytes(f.size) : '';
      });
      nRun.addEventListener('click', async function () {
        var f = nFile.files && nFile.files[0];
        if (!f) return;
        clearProError();
        setProBusy(nRun, 'Numbering…', true);
        try {
          var bytes = await readBytes(f);
          var opts = {
            template: document.getElementById('numberTemplate').value,
            align: document.getElementById('numberAlign').value,
            vertical: document.getElementById('numberVertical').value,
            start: document.getElementById('numberStart').value,
            size: document.getElementById('numberSize').value,
            margin: document.getElementById('numberMargin').value,
            skipFirst: document.getElementById('numberSkipFirst').checked,
            name: baseName(f.name)
          };
          var out = await addPageNumbers(bytes, opts, progressFn(nStatus));
          var name = baseName(f.name) + '-numbered.pdf';
          browserDownload(out.bytes, name, 'application/pdf');
          showProResult(name, out.bytes, 'application/pdf', out.pages + (out.pages === 1 ? ' page' : ' pages') + ' numbered');
        } catch (err) {
          showProError('Could not add page numbers', (err && err.message) || String(err));
        } finally {
          if (nStatus) nStatus.hidden = true;
          setProBusy(nRun, '', false);
        }
      });
    }

    /* ---- PDF → images ---- */
    var iFile = document.getElementById('imagesFile');
    var iRun = document.getElementById('imagesRun');
    var iInfo = document.getElementById('imagesFilesInfo');
    var iStatus = document.getElementById('imagesStatus');
    if (iFile && iRun) {
      iFile.addEventListener('change', function () {
        var f = iFile.files && iFile.files[0];
        iRun.disabled = !f;
        if (iInfo) iInfo.textContent = f ? f.name + ' · ' + formatBytes(f.size) : '';
      });
      iRun.addEventListener('click', async function () {
        var f = iFile.files && iFile.files[0];
        if (!f) return;
        clearProError();
        setProBusy(iRun, 'Rendering…', true);
        try {
          var bytes = await readBytes(f);
          var out = await pdfToImages(bytes, {
            format: document.getElementById('imagesFormat').value,
            dpi: document.getElementById('imagesDpi').value,
            range: document.getElementById('imagesRange').value,
            name: baseName(f.name)
          }, progressFn(iStatus));
          if (out.single) {
            var mime = /\\.png$/i.test(out.single.name) ? 'image/png' : 'image/jpeg';
            browserDownload(out.single.bytes, out.single.name, mime);
            showProResult(out.single.name, out.single.bytes, mime, '1 image (page ' + out.single.page + ')');
          } else {
            browserDownload(out.zip.bytes, out.zip.name, 'application/zip');
            showProResult(out.zip.name, out.zip.bytes, 'application/zip', out.files.length + ' images, one ZIP');
          }
        } catch (err) {
          showProError('Could not export the pages', (err && err.message) || String(err));
        } finally {
          if (iStatus) iStatus.hidden = true;
          setProBusy(iRun, '', false);
        }
      });
    }

    /* ---- batch ---- */
    var bFile = document.getElementById('batchFile');
    var bRun = document.getElementById('batchRun');
    var bInfo = document.getElementById('batchFilesInfo');
    var bStatus = document.getElementById('batchStatus');
    var bReport = document.getElementById('batchReport');
    var bJob = document.getElementById('batchJob');
    if (bFile && bRun) {
      var syncBatchFields = function () {
        var job = bJob ? bJob.value : 'compress';
        $$('[data-batch-for]', pane).forEach(function (el) { el.hidden = el.getAttribute('data-batch-for') !== job; });
      };
      if (bJob) bJob.addEventListener('change', syncBatchFields);
      syncBatchFields();
      bFile.addEventListener('change', function () {
        var files = bFile.files ? Array.prototype.slice.call(bFile.files) : [];
        bRun.disabled = files.length === 0;
        if (bInfo) bInfo.textContent = files.length ? files.length + (files.length === 1 ? ' file' : ' files') + ' selected' : '';
        if (bReport) bReport.hidden = true;
      });
      bRun.addEventListener('click', async function () {
        var files = bFile.files ? Array.prototype.slice.call(bFile.files) : [];
        if (!files.length) return;
        clearProError();
        setProBusy(bRun, 'Batching…', true);
        try {
          var job = bJob ? bJob.value : 'compress';
          var opts = job === 'compress'
            ? { job: 'compress', quality: document.getElementById('batchQuality').value, dpi: document.getElementById('batchDpi').value }
            : {
                job: 'number',
                template: document.getElementById('batchTemplate').value,
                start: document.getElementById('batchStart').value,
                align: document.getElementById('numberAlign') ? document.getElementById('numberAlign').value : 'center',
                vertical: 'bottom', size: 10, margin: 28,
                skipFirst: document.getElementById('batchSkipFirst').checked
              };
          var out = await runBatch(files, opts, progressFn(bStatus));
          browserDownload(out.bytes, out.name, 'application/zip');
          showProResult(out.name, out.bytes, 'application/zip', out.count + ' of ' + files.length + ' files processed');
          if (bReport) reportLines(bReport, out.report, job);
        } catch (err) {
          showProError('Could not run the batch', (err && err.message) || String(err));
        } finally {
          if (bStatus) bStatus.hidden = true;
          setProBusy(bRun, '', false);
        }
      });
    }
  }

  function wireLicenseForms() {
    $$('[data-license-form]').forEach(function (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var input = form.querySelector('[data-license-key]');
        var btn = form.querySelector('[data-license-activate]');
        if (!manager) return;
        var raw = input ? input.value : '';
        setProBusy(btn, 'Checking…', true);
        try {
          var res = await manager.activate(raw);
          if (res.ok && input) input.value = '';
        } finally {
          setProBusy(btn, '', false);
        }
      });
    });

    $$('[data-license-signout]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        if (!manager) return;
        btn.disabled = true;
        try { await manager.signOut(); } finally { btn.disabled = false; }
      });
    });

    $$('[data-pro-retry]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        if (!manager) return;
        btn.disabled = true;
        try { await manager.retry(); } finally { btn.disabled = false; }
      });
    });
  }

  function wireUnlockPanel() {
    var panel = document.getElementById('unlockPanel');
    if (!panel) return;
    var close = document.getElementById('unlockClose');
    if (close) close.addEventListener('click', closeUnlock);
    panel.addEventListener('click', function (e) { if (e.target === panel) closeUnlock(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) closeUnlock();
    });
    var nav = document.getElementById('navPro');
    if (nav && nav.hasAttribute('data-pro-nav')) {
      nav.addEventListener('click', function (e) {
        if (manager && manager.getState().pro) {
          e.preventDefault();
          openUnlock();
        }
      });
    }
  }

  function wireWelcome() {
    if (!/[?&]welcome=1/.test(location.search)) return;
    $$('[data-welcome]').forEach(function (el) { el.hidden = false; });
    var params = new URLSearchParams(location.search);
    var checkoutId = params.get('checkout_id');
    $$('[data-welcome-checkout]').forEach(function (el) {
      if (checkoutId) el.textContent = 'Checkout reference: ' + checkoutId;
    });
  }

  function init() {
    cfg = (root.SITE_CONFIG || {}).polar || null;
    var License = root.ProLicense;
    var configured = !!(License && License.isConfigured(cfg));
    applyStaticLinks();

    if (!configured) {
      document.documentElement.classList.add('pro-unconfigured');
      var proTab = document.querySelector('.tab[data-mode="pro"]');
      if (proTab) proTab.hidden = true;
      renderState({ status: 'unconfigured', pro: false, message: 'Coming soon — Pro is not open yet.', deviceLabel: '', offlineRemainingMs: 0 });
      return;
    }

    manager = License.createManager({
      cfg: cfg,
      fetchImpl: function (url, options) { return window.fetch(url, options); },
      storage: License.safeStorage(),
      userAgent: navigator.userAgent
    });
    root.PDFStudioPro = manager;
    manager.subscribe(renderState);
    manager.init();

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && manager) manager.refreshIfStale();
    });

    wireUnlockPanel();
    wireLicenseForms();
    wireTools();
    wireWelcome();
  }

  if (hasDocument()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }

  return {
    formatBytes: formatBytes,
    baseName: baseName,
    clampInt: clampInt,
    compressOptions: compressOptions,
    formatLabel: formatLabel,
    anchorFor: anchorFor,
    toPagePoint: toPagePoint,
    imagePageList: imagePageList,
    compressPdf: compressPdf,
    addPageNumbers: addPageNumbers,
    pdfToImages: pdfToImages,
    runBatch: runBatch
  };
});
