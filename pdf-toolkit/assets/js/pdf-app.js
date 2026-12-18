/*!
 * pdf-app.js — PDF Studio UI.
 * Loads files in the browser, renders page thumbnails with pdf.js, keeps an
 * ordered page model, and assembles the output with pdf-core.js (pdf-lib).
 * No network requests are made with the visitor's files.
 */
(function () {
  'use strict';

  var Core = window.PDFCore;
  var PDFLib = window.PDFLib;

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  var state = {
    mode: 'merge',
    sources: {},          // id -> source record
    pages: [],            // [{sourceId, pageIndex, rotation}]
    order: [],            // source ids in the order they were added
    nextId: 1,
    busy: false,
    outputUrl: null,
    pdfjsDocs: {}         // sourceId -> pdf.js document (thumbnails only)
  };

  var els = {};
  var observer = null;
  var dragIndex = -1;

  /* ------------------------------------------------------------------ *
   * Small utilities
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

  function toast(msg) {
    if (window.WEBTOOL && window.WEBTOOL.toast) window.WEBTOOL.toast(msg);
  }

  function errorBox(title, detail) {
    els.error.hidden = false;
    els.error.innerHTML = '';
    var strong = document.createElement('strong');
    strong.textContent = title;
    var p = document.createElement('span');
    p.textContent = detail || '';
    els.error.appendChild(strong);
    if (detail) els.error.appendChild(p);
  }

  function clearError() { els.error.hidden = true; els.error.textContent = ''; }

  function setBusy(on, label) {
    state.busy = on;
    document.body.classList.toggle('is-busy', on);
    if (els.progress) {
      els.progress.hidden = !on;
      if (on) els.progress.textContent = label || 'Working…';
    }
    refreshButtons();
  }

  function refreshButtons() {
    var hasPages = state.pages.length > 0;
    var hasPdf = state.order.some(function (id) { return state.sources[id].kind === 'pdf'; });
    var hasImage = state.order.some(function (id) { return state.sources[id].kind === 'image'; });

    els.mergeBtn.disabled = state.busy || !hasPages;
    els.splitBtn.disabled = state.busy || !hasPdf;
    els.pagesCard.hidden = !hasPages;
    els.dropzone.classList.toggle('is-compact', hasPages);
    els.imgOptions.hidden = !hasImage;
    els.pagesTitle.textContent = hasPages
      ? state.pages.length + (state.pages.length === 1 ? ' page' : ' pages') + ' · ' + state.order.length + (state.order.length === 1 ? ' file' : ' files')
      : 'No pages yet';
    els.pagesSub.textContent = hasPages
      ? (state.mode === 'split'
        ? 'Page numbers in the split panel follow this order.'
        : 'This is the order pages will appear in the finished PDF.')
      : '';

    if (state.mode === 'split') updateSplitPreview();
    updateMergeHint();
  }

  function updateMergeHint() {
    if (!els.mergeHint) return;
    if (!state.pages.length) { els.mergeHint.textContent = 'Add a PDF or image to begin.'; return; }
    var s = Core.summarize(state.pages);
    var parts = [s.pages + ' pages', s.files + (s.files === 1 ? ' file' : ' files')];
    if (s.rotated) parts.push(s.rotated + ' rotated');
    els.mergeHint.textContent = 'Output: ' + parts.join(' · ') + '.';
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(new Uint8Array(reader.result)); };
      reader.onerror = function () { reject(new Error('Could not read ' + file.name)); };
      reader.readAsArrayBuffer(file);
    });
  }

  function imageInfo(blob) {
    if (window.createImageBitmap) {
      return createImageBitmap(blob).then(function (bmp) {
        var info = { width: bmp.width, height: bmp.height };
        if (bmp.close) bmp.close();
        return info;
      });
    }
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Unsupported image')); };
      img.src = url;
    });
  }

  /** WebP (and anything the browser can decode but pdf-lib cannot embed) → PNG. */
  function toPngBytes(blob) {
    return imageInfo(blob).then(function (info) {
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = info.width;
          canvas.height = info.height;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(url);
          canvas.toBlob(function (out) {
            if (!out) return reject(new Error('Could not convert image'));
            readFile(out).then(resolve).catch(reject);
          }, 'image/png');
        };
        img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Unsupported image')); };
        img.src = url;
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Adding files
   * ------------------------------------------------------------------ */

  function sourceLabel(name) {
    return name.replace(/\.[^.]+$/, '');
  }

  async function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    clearError();
    setBusy(true, 'Reading files…');
    var added = 0;

    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      var isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
      var isImage = /^image\//.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);

      try {
        if (isPdf) {
          var bytes = await readFile(file);
          var doc;
          try {
            doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
          } catch (err) {
            if (/encrypt/i.test(String(err && err.message))) {
              throw new Error('“' + file.name + '” is password-protected. Open it once in a PDF reader, save an unprotected copy, then add that.');
            }
            throw new Error('“' + file.name + '” could not be read as a PDF.');
          }
          var id = 's' + state.nextId++;
          state.sources[id] = {
            id: id, kind: 'pdf', name: file.name, size: file.size,
            bytes: bytes, doc: doc, pageCount: doc.getPageCount()
          };
          state.order.push(id);
          for (var p = 0; p < doc.getPageCount(); p++) {
            state.pages.push({ sourceId: id, pageIndex: p, rotation: 0 });
          }
          added++;
        } else if (isImage) {
          var type = 'jpg';
          var imageBytes;
          if (/png$/i.test(file.name) || file.type === 'image/png') {
            type = 'png';
            imageBytes = await readFile(file);
          } else if (/\.(jpe?g)$/i.test(file.name) || file.type === 'image/jpeg') {
            type = 'jpg';
            imageBytes = await readFile(file);
          } else {
            type = 'png';
            imageBytes = await toPngBytes(file);
          }
          var info = await imageInfo(file);
          var iid = 's' + state.nextId++;
          state.sources[iid] = {
            id: iid, kind: 'image', name: file.name, size: file.size,
            bytes: imageBytes, imageType: type, width: info.width, height: info.height,
            pageCount: 1, previewUrl: URL.createObjectURL(file)
          };
          state.order.push(iid);
          state.pages.push({ sourceId: iid, pageIndex: 0, rotation: 0 });
          added++;
        } else {
          toast('Skipped ' + file.name + ' — only PDF, JPG, PNG and WebP are supported.');
        }
      } catch (err) {
        errorBox('Could not add a file', err.message || String(err));
      }
    }

    setBusy(false);
    if (added) {
      renderFiles();
      renderPages();
      if (state.order.length === 1 && els.outName.value === 'merged') {
        var only = state.sources[state.order[0]];
        els.outName.value = Core.sanitizeFilename(sourceLabel(only.name) + '-edited', 'document');
      }
      refreshButtons();
      toast(added + (added === 1 ? ' file added' : ' files added'));
    }
  }

  /* ------------------------------------------------------------------ *
   * Rendering: file list
   * ------------------------------------------------------------------ */

  function renderFiles() {
    els.fileList.innerHTML = '';
    state.order.forEach(function (id) {
      var src = state.sources[id];
      var li = document.createElement('li');
      li.className = 'file-item';

      var ico = document.createElement('span');
      ico.className = 'file-ico';
      ico.textContent = src.kind === 'pdf' ? 'PDF' : 'IMG';

      var meta = document.createElement('span');
      meta.className = 'file-meta';
      var name = document.createElement('span');
      name.className = 'file-name';
      name.textContent = src.name;
      name.title = src.name;
      var sub = document.createElement('span');
      sub.className = 'file-sub';
      sub.textContent = (src.kind === 'pdf' ? src.pageCount + (src.pageCount === 1 ? ' page' : ' pages') : src.width + '×' + src.height + ' px') +
        ' · ' + formatBytes(src.size);
      meta.appendChild(name);
      meta.appendChild(sub);

      var remove = document.createElement('button');
      remove.className = 'icon-btn';
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + src.name);
      remove.textContent = '×';
      remove.addEventListener('click', function () { removeSource(id); });

      li.appendChild(ico);
      li.appendChild(meta);
      li.appendChild(remove);
      els.fileList.appendChild(li);
    });
    els.fileList.hidden = !state.order.length;
    var noFiles = document.getElementById('noFilesHint');
    if (noFiles) noFiles.hidden = state.order.length > 0;
  }

  function removeSource(id) {
    var src = state.sources[id];
    state.pages = state.pages.filter(function (ref) { return ref.sourceId !== id; });
    state.order = state.order.filter(function (x) { return x !== id; });
    if (src && src.previewUrl) URL.revokeObjectURL(src.previewUrl);
    if (state.pdfjsDocs[id]) { try { state.pdfjsDocs[id].destroy(); } catch (e) {} delete state.pdfjsDocs[id]; }
    delete state.sources[id];
    renderFiles();
    renderPages();
    refreshButtons();
  }

  /* ------------------------------------------------------------------ *
   * Rendering: page grid
   * ------------------------------------------------------------------ */

  function renderPages() {
    if (observer) { observer.disconnect(); observer = null; }
    els.pageGrid.innerHTML = '';

    state.pages.forEach(function (ref, index) {
      var card = document.createElement('div');
      card.className = 'page-card';
      card.setAttribute('role', 'listitem');
      card.setAttribute('draggable', 'true');
      card.dataset.index = String(index);

      var thumbWrap = document.createElement('div');
      thumbWrap.className = 'page-thumb';

      var badge = document.createElement('span');
      badge.className = 'page-badge';
      badge.textContent = String(index + 1);
      thumbWrap.appendChild(badge);

      if (ref.rotation) {
        var rot = document.createElement('span');
        rot.className = 'page-rot';
        rot.textContent = ref.rotation + '°';
        thumbWrap.appendChild(rot);
      }

      var canvas = null;
      var src = state.sources[ref.sourceId];
      if (src.kind === 'image' && src.previewUrl) {
        var img = document.createElement('img');
        img.src = src.previewUrl;
        img.alt = 'Page ' + (index + 1) + ' from ' + src.name;
        img.loading = 'lazy';
        img.style.transform = ref.rotation ? 'rotate(' + ref.rotation + 'deg)' : '';
        thumbWrap.appendChild(img);
      } else {
        canvas = document.createElement('canvas');
        canvas.className = 'page-canvas';
        canvas.setAttribute('aria-label', 'Page ' + (index + 1) + ' from ' + src.name);
        thumbWrap.appendChild(canvas);
        canvas._ref = ref;
        canvas._card = card;
        if (!observer) {
          observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              if (!entry.isIntersecting) return;
              var c = entry.target;
              observer.unobserve(c);
              renderThumb(c, c._ref, c._card);
            });
          }, { rootMargin: '300px 0px' });
        }
        observer.observe(canvas);
      }

      var foot = document.createElement('div');
      foot.className = 'page-foot';
      var label = document.createElement('span');
      label.className = 'page-label';
      label.textContent = src.kind === 'pdf' ? src.name + ' · p.' + (ref.pageIndex + 1) : src.name;
      label.title = label.textContent;
      foot.appendChild(label);

      var tools = document.createElement('div');
      tools.className = 'page-tools';
      tools.appendChild(toolBtn('↺', 'Rotate page ' + (index + 1) + ' left', function () { rotate(index, -90); }));
      tools.appendChild(toolBtn('↻', 'Rotate page ' + (index + 1) + ' right', function () { rotate(index, 90); }));
      tools.appendChild(toolBtn('‹', 'Move page ' + (index + 1) + ' earlier', function () { move(index, index - 1); }));
      tools.appendChild(toolBtn('›', 'Move page ' + (index + 1) + ' later', function () { move(index, index + 1); }));
      tools.appendChild(toolBtn('×', 'Delete page ' + (index + 1), function () { removePage(index); }, 'danger'));

      card.appendChild(thumbWrap);
      card.appendChild(foot);
      card.appendChild(tools);

      card.addEventListener('dragstart', function (e) {
        dragIndex = index;
        card.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', String(index)); } catch (err) {}
        }
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('is-dragging');
        dragIndex = -1;
        $$('.page-card.is-over').forEach(function (c) { c.classList.remove('is-over'); });
      });
      card.addEventListener('dragover', function (e) {
        if (dragIndex < 0) return;
        e.preventDefault();
        card.classList.add('is-over');
      });
      card.addEventListener('dragleave', function () { card.classList.remove('is-over'); });
      card.addEventListener('drop', function (e) {
        e.preventDefault();
        card.classList.remove('is-over');
        var from = dragIndex;
        if (e.dataTransfer && e.dataTransfer.getData) {
          var raw = e.dataTransfer.getData('text/plain');
          if (raw !== '' && !isNaN(parseInt(raw, 10))) from = parseInt(raw, 10);
        }
        if (from >= 0 && from !== index) move(from, index);
      });

      els.pageGrid.appendChild(card);
    });
  }

  function toolBtn(glyph, label, handler, extra) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn' + (extra ? ' icon-btn-' + extra : '');
    b.textContent = glyph;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', handler);
    return b;
  }

  async function renderThumb(canvas, ref, card) {
    var src = state.sources[ref.sourceId];
    if (!src || src.kind !== 'pdf') return;
    try {
      var pdfjsDoc = state.pdfjsDocs[src.id];
      if (!pdfjsDoc) {
        pdfjsDoc = await window.pdfjsLib.getDocument({
          data: src.bytes.slice(0),
          disableAutoFetch: true,
          disableStream: true,
          isEvalSupported: false
        }).promise;
        state.pdfjsDocs[src.id] = pdfjsDoc;
      }
      var page = await pdfjsDoc.getPage(ref.pageIndex + 1);
      var base = page.getViewport({ scale: 1, rotation: ref.rotation || 0 });
      var cssWidth = card ? card.clientWidth - 2 : 170;
      if (!cssWidth || cssWidth < 40) cssWidth = 170;
      var scale = cssWidth / base.width;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var viewport = page.getViewport({ scale: scale * dpr, rotation: ref.rotation || 0 });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = '100%';
      canvas.style.height = 'auto';
      var ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: viewport }).promise;
      card.classList.add('has-thumb');
    } catch (err) {
      card.classList.add('thumb-failed');
      var ph = document.createElement('span');
      ph.className = 'thumb-fallback';
      ph.textContent = 'p.' + (ref.pageIndex + 1);
      card.querySelector('.page-thumb').appendChild(ph);
    }
  }

  function rotate(index, delta) {
    state.pages[index] = Core.rotateRef(state.pages[index], delta);
    renderPages();
    refreshButtons();
  }

  function move(from, to) {
    if (to < 0 || to >= state.pages.length || from === to) return;
    state.pages = Core.moveItem(state.pages, from, to);
    renderPages();
    refreshButtons();
    var moved = els.pageGrid.querySelector('.page-card[data-index="' + to + '"]');
    if (moved) moved.classList.add('just-moved');
  }

  function removePage(index) {
    if (state.pages.length === 1) {
      toast('That is the only page left — use “Clear all” instead.');
      return;
    }
    state.pages.splice(index, 1);
    renderPages();
    refreshButtons();
  }

  function resetOrder() {
    state.pages = [];
    state.order.forEach(function (id) {
      var src = state.sources[id];
      for (var p = 0; p < src.pageCount; p++) {
        state.pages.push({ sourceId: id, pageIndex: p, rotation: 0 });
      }
    });
    renderPages();
    refreshButtons();
    toast('Order and rotations reset');
  }

  function clearAll() {
    Object.keys(state.sources).forEach(function (id) {
      var src = state.sources[id];
      if (src.previewUrl) URL.revokeObjectURL(src.previewUrl);
    });
    Object.keys(state.pdfjsDocs).forEach(function (id) {
      try { state.pdfjsDocs[id].destroy(); } catch (e) {}
    });
    if (observer) { observer.disconnect(); observer = null; }
    state.sources = {};
    state.pages = [];
    state.order = [];
    state.pdfjsDocs = {};
    els.fileInput.value = '';
    els.outName.value = 'merged';
    els.resultCard.hidden = true;
    renderFiles();
    renderPages();
    refreshButtons();
    clearError();
  }

  /* ------------------------------------------------------------------ *
   * Mode switch
   * ------------------------------------------------------------------ */

  function setMode(mode) {
    state.mode = mode;
    $$('.tab').forEach(function (tab) {
      var active = tab.dataset.mode === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    $$('[data-pane]').forEach(function (pane) { pane.hidden = pane.dataset.pane !== mode; });
    var studio = $('.studio');
    if (studio) studio.hidden = mode === 'pro';
    els.modeHint.textContent = mode === 'merge'
      ? 'Put pages from several PDFs (and photos) in the order you want, then save one file.'
      : mode === 'split'
        ? 'Pick pages to pull out — by range, one page per file, or every N pages.'
        : 'Pro tools — compress, number, export and batch-process PDFs without uploading.';
    refreshButtons();
  }

  /* ------------------------------------------------------------------ *
   * Split preview
   * ------------------------------------------------------------------ */

  function splitPlan() {
    var total = state.pages.length;
    if (!total) return { ok: false, error: 'Add a PDF first.' };
    var mode = els.splitMode.value;
    if (mode === 'every') return Core.splitEveryPage(total);
    if (mode === 'chunk') return Core.chunkPages(total, els.chunkSize.value);
    return Core.parseRanges(els.rangesInput.value, total);
  }

  function updateSplitPreview() {
    if (!els.splitPreview) return;
    var plan = splitPlan();
    els.splitPreview.innerHTML = '';
    els.splitBtn.disabled = state.busy || !plan.ok;
    if (!plan.ok) {
      els.splitPreview.className = 'split-preview is-error';
      els.splitPreview.textContent = plan.error;
      return;
    }
    els.splitPreview.className = 'split-preview';
    var head = document.createElement('p');
    head.className = 'sp-head';
    head.textContent = plan.groups.length + (plan.groups.length === 1 ? ' file' : ' files') + ' · ' +
      plan.groups.reduce(function (n, g) { return n + g.pages.length; }, 0) + ' pages';
    els.splitPreview.appendChild(head);
    var list = document.createElement('ul');
    list.className = 'sp-list';
    plan.groups.slice(0, 8).forEach(function (g, i) {
      var li = document.createElement('li');
      var b = document.createElement('b');
      b.textContent = Core.groupFileName('file', g, false).replace(/^file-/, '');
      var span = document.createElement('span');
      span.textContent = g.pages.length + (g.pages.length === 1 ? ' page' : ' pages');
      li.appendChild(b);
      li.appendChild(span);
      list.appendChild(li);
    });
    if (plan.groups.length > 8) {
      var more = document.createElement('li');
      more.className = 'sp-more';
      more.textContent = '+ ' + (plan.groups.length - 8) + ' more';
      list.appendChild(more);
    }
    els.splitPreview.appendChild(list);
  }

  /* ------------------------------------------------------------------ *
   * Output
   * ------------------------------------------------------------------ */

  function showResult(name, bytes, pages, kind) {
    if (state.outputUrl) { URL.revokeObjectURL(state.outputUrl); state.outputUrl = null; }
    var blob = new Blob([bytes], { type: kind === 'zip' ? 'application/zip' : 'application/pdf' });
    state.outputUrl = URL.createObjectURL(blob);

    els.resultCard.hidden = false;
    els.resultName.textContent = name;
    els.resultMeta.textContent = formatBytes(blob.size) + (kind === 'zip' ? ' · ZIP archive' : ' · ' + pages + (pages === 1 ? ' page' : ' pages')) + ' · built on this device';
    els.resultDownload.onclick = function () {
      var a = document.createElement('a');
      a.href = state.outputUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };
    els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function runMerge() {
    if (state.busy || !state.pages.length) return;
    clearError();
    setBusy(true, 'Building your PDF…');
    try {
      var name = Core.sanitizeFilename(els.outName.value, 'merged') + '.pdf';
      var bytes = await Core.buildPdf(state.sources, state.pages, {
        pageSize: els.pageSize.value,
        margin: parseInt(els.margin.value, 10) || 0,
        orientation: 'auto',
        title: name.replace(/\.pdf$/i, '')
      });
      showResult(name, bytes, state.pages.length, 'pdf');
      download(new Blob([bytes], { type: 'application/pdf' }), name);
      toast('PDF ready — ' + formatBytes(bytes.length));
    } catch (err) {
      errorBox('Could not build the PDF', err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function runSplit() {
    if (state.busy) return;
    var plan = splitPlan();
    if (!plan.ok) { errorBox('Check the page numbers', plan.error); return; }
    clearError();
    setBusy(true, 'Splitting your PDF…');
    try {
      var base = Core.sanitizeFilename(els.outName.value, 'document');
      var files = [];
      for (var i = 0; i < plan.groups.length; i++) {
        var group = plan.groups[i];
        var refs = Core.refsForGroup(state.pages, group);
        var bytes = await Core.buildPdf(state.sources, refs, {
          pageSize: els.pageSize.value,
          margin: parseInt(els.margin.value, 10) || 0,
          orientation: 'auto',
          title: base + ' — ' + group.label
        });
        files.push({ name: Core.groupFileName(base, group, plan.groups.length === 1), bytes: bytes });
      }

      if (files.length === 1) {
        showResult(files[0].name, files[0].bytes, plan.groups[0].pages.length, 'pdf');
        download(new Blob([files[0].bytes], { type: 'application/pdf' }), files[0].name);
        toast('PDF ready — ' + formatBytes(files[0].bytes.length));
      } else if (els.zipOutput.checked) {
        var zipEntries = {};
        var used = {};
        files.forEach(function (f) {
          var safe = Core.uniqueName(f.name, used);
          zipEntries[safe] = f.bytes;
        });
        var zipped = window.fflate.zipSync(zipEntries, { level: 0 });
        var zipName = base + '-split.zip';
        showResult(zipName, zipped, 0, 'zip');
        download(new Blob([zipped], { type: 'application/zip' }), zipName);
        toast(files.length + ' PDFs zipped — ' + formatBytes(zipped.length));
      } else {
        files.forEach(function (f, idx) {
          setTimeout(function () {
            download(new Blob([f.bytes], { type: 'application/pdf' }), f.name);
          }, idx * 350);
        });
        showResult(files[0].name, files[0].bytes, plan.groups[0].pages.length, 'pdf');
        toast(files.length + ' PDFs — your browser may ask to allow multiple downloads');
      }
    } catch (err) {
      errorBox('Could not split the PDF', err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  /* ------------------------------------------------------------------ *
   * Wiring
   * ------------------------------------------------------------------ */

  function init() {
    els = {
      dropzone: $('#dropzone'),
      fileInput: $('#fileInput'),
      pickBtn: $('#pickBtn'),
      pagesCard: $('#pagesCard'),
      pagesTitle: $('#pagesTitle'),
      pagesSub: $('#pagesSub'),
      pageGrid: $('#pageGrid'),
      fileList: $('#fileList'),
      outName: $('#outName'),
      pageSize: $('#pageSize'),
      margin: $('#margin'),
      imgOptions: $('#imgOptions'),
      mergeBtn: $('#mergeBtn'),
      mergeHint: $('#mergeHint'),
      splitBtn: $('#splitBtn'),
      splitMode: $('#splitMode'),
      rangesInput: $('#rangesInput'),
      rangesField: $('#rangesField'),
      chunkField: $('#chunkField'),
      chunkSize: $('#chunkSize'),
      splitPreview: $('#splitPreview'),
      zipOutput: $('#zipOutput'),
      modeHint: $('#modeHint'),
      resultCard: $('#resultCard'),
      resultName: $('#resultName'),
      resultMeta: $('#resultMeta'),
      resultDownload: $('#resultDownload'),
      error: $('#errorBox'),
      progress: $('#progress')
    };

    if (!window.PDFLib || !window.PDFCore) {
      errorBox('The PDF engine did not load', 'Reload the page. If it keeps happening, an extension may be blocking scripts from this site.');
      return;
    }
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdf.worker.min.js';
    }

    els.pickBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      els.fileInput.click();
    });
    els.dropzone.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      els.fileInput.click();
    });
    els.dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInput.click();
      }
    });
    els.fileInput.addEventListener('change', function () {
      addFiles(els.fileInput.files).then(function () { els.fileInput.value = ''; });
    });
    $('#addMoreBtn').addEventListener('click', function () { els.fileInput.click(); });

    var dz = els.dropzone;
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) {
        e.preventDefault();
        e.stopPropagation();
        dz.classList.add('is-over');
      });
    });
    ['dragleave', 'dragend'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) {
        if (e.target === dz) dz.classList.remove('is-over');
      });
    });
    dz.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      dz.classList.remove('is-over');
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });
    // Dropping a file anywhere else on the page must not navigate away.
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      if (e.target.closest && e.target.closest('.page-card')) return;
      if (e.target === dz || dz.contains(e.target)) return;
      e.preventDefault();
    });

    $('#resetBtn').addEventListener('click', resetOrder);
    $('#clearBtn').addEventListener('click', clearAll);
    els.mergeBtn.addEventListener('click', runMerge);
    els.splitBtn.addEventListener('click', runSplit);

    $$('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { setMode(tab.dataset.mode); });
    });
    els.splitMode.addEventListener('change', function () {
      var mode = els.splitMode.value;
      els.rangesField.hidden = mode !== 'ranges';
      els.chunkField.hidden = mode !== 'chunk';
      updateSplitPreview();
    });
    [els.rangesInput, els.chunkSize].forEach(function (input) {
      input.addEventListener('input', updateSplitPreview);
    });
    els.outName.addEventListener('input', function () {
      els.outName.value = els.outName.value.replace(/[\\/:*?"<>|]/g, '');
    });

    setMode('merge');
    refreshButtons();
    window.addEventListener('resize', function () {
      // Canvas thumbnails keep their aspect ratio; only re-render on a real breakpoint change.
      clearTimeout(window.__pdfResizeTimer);
      window.__pdfResizeTimer = setTimeout(function () { renderPages(); }, 400);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
