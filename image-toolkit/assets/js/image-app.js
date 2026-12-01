/*!
 * image-app.js — Image Toolkit UI.
 * Reads photos with the browser, resizes on a canvas, re-encodes to JPEG / WebP /
 * PNG (or keeps the original file when re-encoding would only make it bigger) and
 * zips the results with fflate. No image is ever sent anywhere.
 */
(function () {
  'use strict';

  var Core = window.ImageCore;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var state = {
    items: [],
    seq: 1,
    busy: false,
    generation: 0,
    settings: {
      format: 'keep',
      quality: 80,
      resize: 'longest',
      maxSide: 1920,
      width: 1080,
      height: 1080,
      suffix: '-compressed'
    },
    zipUrl: null
  };

  var els = {};
  var queueTimer = null;
  var heicLoading = null;

  /* ------------------------------------------------------------------ *
   * helpers
   * ------------------------------------------------------------------ */

  function toast(msg) {
    if (window.WEBTOOL && window.WEBTOOL.toast) window.WEBTOOL.toast(msg);
  }

  function errorBox(title, detail) {
    els.error.hidden = false;
    els.error.innerHTML = '';
    var strong = document.createElement('strong');
    strong.textContent = title;
    els.error.appendChild(strong);
    if (detail) {
      var span = document.createElement('span');
      span.textContent = detail;
      els.error.appendChild(span);
    }
  }

  function clearError() { els.error.hidden = true; els.error.textContent = ''; }

  function readBlob(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(new Uint8Array(fr.result)); };
      fr.onerror = function () { reject(new Error('Could not read the image data.')); };
      fr.readAsArrayBuffer(blob);
    });
  }

  function loadHeic() {
    if (window.heic2any) return Promise.resolve();
    if (heicLoading) return heicLoading;
    heicLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'assets/vendor/heic2any.min.js';
      s.onload = function () { resolve(); };
      s.onerror = function () { heicLoading = null; reject(new Error('The HEIC converter could not be loaded. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
    return heicLoading;
  }

  function heicToJpeg(file) {
    return loadHeic().then(function () {
      return window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.94, multiple: false });
    }).then(function (out) {
      return Array.isArray(out) ? out[0] : out;
    });
  }

  function decode(blob) {
    if (window.createImageBitmap) {
      return createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function () {
        return createImageBitmap(blob);
      });
    }
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('This browser cannot read the image.')); };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) { resolve(blob); }, mime, quality);
      } else {
        resolve(null);
      }
    });
  }

  function encode(bitmap, target, format, quality) {
    var canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    var ctx = canvas.getContext('2d');
    if (!ctx) return Promise.resolve(null);
    // JPEG has no alpha: fill white instead of letting transparency turn black.
    if (format !== 'png') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, target.width, target.height);
    }
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, target.width, target.height);
    var mime = Core.mimeFor(format);
    return canvasToBlob(canvas, mime, Core.clampQuality(quality) / 100).then(function (blob) {
      // Some browsers silently fall back to PNG for an unsupported type.
      if (blob && blob.type !== mime) {
        return canvasToBlob(canvas, 'image/jpeg', Core.clampQuality(quality) / 100);
      }
      return blob;
    });
  }

  /* ------------------------------------------------------------------ *
   * files
   * ------------------------------------------------------------------ */

  function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    clearError();
    var accepted = 0;

    files.forEach(function (file) {
      var fmt = Core.detectFormat(file.name, file.type);
      var looksLikeImage = /^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i.test(file.name);
      if (!looksLikeImage) {
        toast('Skipped ' + file.name + ' — that is not an image.');
        return;
      }
      var item = {
        id: 'i' + state.seq++,
        file: file,
        name: file.name,
        size: file.size,
        fmt: fmt,
        width: 0,
        height: 0,
        thumbUrl: null,
        status: 'waiting',
        out: null,
        error: ''
      };
      if (fmt !== 'heic') item.thumbUrl = URL.createObjectURL(file);
      state.items.push(item);
      accepted++;
    });

    if (!accepted) return;
    render();
    scheduleProcessing(30);
    toast(accepted + (accepted === 1 ? ' image added' : ' images added'));
  }

  function removeItem(id) {
    var item = state.items.find(function (x) { return x.id === id; });
    if (!item) return;
    if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
    if (item.out && item.out.url) URL.revokeObjectURL(item.out.url);
    state.items = state.items.filter(function (x) { return x.id !== id; });
    render();
  }

  function clearAll() {
    state.generation++;
    state.items.forEach(function (item) {
      if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
      if (item.out && item.out.url) URL.revokeObjectURL(item.out.url);
    });
    state.items = [];
    els.fileInput.value = '';
    if (state.zipUrl) { URL.revokeObjectURL(state.zipUrl); state.zipUrl = null; }
    clearError();
    render();
  }

  /* ------------------------------------------------------------------ *
   * processing
   * ------------------------------------------------------------------ */

  function scheduleProcessing(delay) {
    clearTimeout(queueTimer);
    queueTimer = setTimeout(function () { runQueue(); }, delay === undefined ? 400 : delay);
  }

  async function runQueue() {
    if (state.busy) { scheduleProcessing(500); return; }
    var generation = state.generation;
    state.busy = true;
    renderSummary();

    try {
      for (var i = 0; i < state.items.length; i++) {
        if (generation !== state.generation) break;
        var item = state.items[i];
        if (!item || item.status === 'done' || item.status === 'error') continue;
        await processItem(item, generation);
      }
    } finally {
      state.busy = false;
      renderSummary();
      renderList();
    }
  }

  async function processItem(item, generation) {
    item.status = 'working';
    item.error = '';
    renderSummary();
    renderList();
    try {
      var sourceBlob = item.file;
      var workingFormat = Core.detectFormat(item.name, item.file.type);
      if (Core.isHeic(workingFormat)) {
        sourceBlob = await heicToJpeg(item.file);
        workingFormat = 'jpeg';
      }

      var bitmap = await decode(sourceBlob);
      var width = bitmap.width || bitmap.naturalWidth;
      var height = bitmap.height || bitmap.naturalHeight;
      item.width = width;
      item.height = height;

      var settings = state.settings;
      var target = Core.targetDimensions(width, height, {
        mode: settings.resize,
        maxSide: settings.maxSide,
        width: settings.width,
        height: settings.height
      });

      var outFormat = settings.format === 'keep'
        ? (workingFormat === 'png' || workingFormat === 'webp' ? workingFormat : 'jpeg')
        : settings.format;

      // A PNG of a photo can be an order of magnitude larger than the JPEG it
      // came from; when the visitor keeps the format, that is never helpful.
      if (settings.format === 'keep' && outFormat === 'png' && !target.scaled && workingFormat !== 'png') {
        outFormat = 'jpeg';
      }

      var blob = await encode(bitmap, target, outFormat, settings.quality);
      if (bitmap.close) bitmap.close();

      if (generation !== state.generation) return;
      if (!blob) throw new Error('This browser could not encode the image.');

      var sameFormat = Core.mimeFor(outFormat) === item.file.type;
      var keptOriginal = sameFormat && !target.scaled && blob.size >= item.size;

      if (item.out && item.out.url) URL.revokeObjectURL(item.out.url);
      item.out = keptOriginal
        ? {
          blob: item.file,
          url: URL.createObjectURL(item.file),
          size: item.size,
          width: width,
          height: height,
          name: Core.outputName(item.name, { format: settings.format === 'keep' ? workingFormat : outFormat, suffix: settings.suffix, detectedFormat: workingFormat }),
          kept: true
        }
        : {
          blob: blob,
          url: URL.createObjectURL(blob),
          size: blob.size,
          width: target.width,
          height: target.height,
          name: Core.outputName(item.name, {
            format: outFormat,
            suffix: settings.suffix,
            detectedFormat: workingFormat
          }),
          kept: false
        };
      item.status = 'done';
    } catch (err) {
      if (generation === state.generation) {
        item.status = 'error';
        item.error = err && err.message ? err.message : String(err);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * rendering
   * ------------------------------------------------------------------ */

  function render() {
    var has = state.items.length > 0;
    els.dropzone.classList.toggle('is-compact', has);
    els.listCard.hidden = !has;
    els.summary.hidden = !has;
    els.zipBtn.disabled = !has || state.busy || !state.items.some(function (i) { return i.out; });
    els.clearBtn.disabled = !has;
    if (!has) {
      els.summary.hidden = true;
      els.zipUrl && (function () { URL.revokeObjectURL(state.zipUrl); state.zipUrl = null; })();
    }
    renderSummary();
    renderList();
  }

  function renderSummary() {
    var t = Core.totals(state.items);
    if (!els.summary) return;
    els.summary.hidden = !state.items.length;
    els.sumBefore.textContent = Core.formatBytes(t.before);
    els.sumAfter.textContent = t.done ? Core.formatBytes(t.after) : '—';
    els.sumSaved.textContent = t.done ? t.saved + '%' : '—';
    els.sumCount.textContent = t.done + ' of ' + t.count + (t.count === 1 ? ' image' : ' images');
    var working = state.items.filter(function (i) { return i.status === 'working' || i.status === 'waiting'; }).length;
    els.progress.hidden = !working;
    if (working) {
      els.progress.textContent = 'Optimising… ' + (t.count - working) + ' of ' + t.count + ' done';
    }
    els.zipBtn.disabled = state.busy || !state.items.some(function (i) { return i.out; });
  }

  function renderList() {
    if (!els.imgList) return;
    els.imgList.innerHTML = '';
    state.items.forEach(function (item) {
      var row = document.createElement('li');
      row.className = 'img-row is-' + item.status;

      var thumb = document.createElement('div');
      thumb.className = 'img-thumb';
      if (item.thumbUrl) {
        var img = document.createElement('img');
        img.src = item.thumbUrl;
        img.alt = '';
        img.loading = 'lazy';
        thumb.appendChild(img);
      } else if (item.out && item.out.url) {
        var img2 = document.createElement('img');
        img2.src = item.out.url;
        img2.alt = '';
        thumb.appendChild(img2);
      } else {
        thumb.textContent = item.fmt.toUpperCase();
        thumb.classList.add('is-label');
      }

      var body = document.createElement('div');
      body.className = 'img-body';
      var name = document.createElement('p');
      name.className = 'img-name';
      name.textContent = item.name;
      name.title = item.name;
      var meta = document.createElement('p');
      meta.className = 'img-meta';

      if (item.status === 'error') {
        meta.textContent = item.error;
        meta.classList.add('is-error');
      } else if (item.status === 'done' && item.out) {
        var dims = item.out.width + ' × ' + item.out.height;
        var wasDims = item.width + ' × ' + item.height;
        meta.textContent = (dims !== wasDims ? dims + ' (was ' + wasDims + ')' : dims) +
          ' · ' + Core.formatBytes(item.size) + ' → ' + Core.formatBytes(item.out.size);
      } else if (item.status === 'working') {
        meta.textContent = 'Optimising…';
      } else {
        meta.textContent = Core.formatBytes(item.size) + ' · waiting';
      }
      body.appendChild(name);
      body.appendChild(meta);

      var badge = document.createElement('span');
      badge.className = 'savings';
      if (item.status === 'done' && item.out) {
        var pct = Core.savingsPercent(item.size, item.out.size);
        if (item.out.kept) {
          badge.textContent = 'original kept';
          badge.classList.add('is-neutral');
        } else if (pct > 0) {
          badge.textContent = '−' + pct + '%';
        } else if (pct === 0) {
          badge.textContent = 'same size';
          badge.classList.add('is-neutral');
        } else {
          badge.textContent = '+' + Math.abs(pct) + '%';
          badge.classList.add('is-warn');
        }
      }

      var actions = document.createElement('div');
      actions.className = 'img-actions';
      if (item.out) {
        var dl = document.createElement('a');
        dl.className = 'btn btn-outline btn-sm';
        dl.href = item.out.url;
        dl.download = item.out.name;
        dl.textContent = 'Download';
        actions.appendChild(dl);
      }
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'icon-btn';
      rm.setAttribute('aria-label', 'Remove ' + item.name);
      rm.textContent = '×';
      rm.addEventListener('click', function () { removeItem(item.id); });
      actions.appendChild(rm);

      row.appendChild(thumb);
      row.appendChild(body);
      row.appendChild(badge);
      row.appendChild(actions);
      els.imgList.appendChild(row);
    });
  }

  /* ------------------------------------------------------------------ *
   * zip
   * ------------------------------------------------------------------ */

  async function downloadAll() {
    var done = state.items.filter(function (i) { return i.out; });
    if (!done.length) { toast('Nothing to download yet.'); return; }
    clearError();
    els.zipBtn.disabled = true;
    els.zipBtn.textContent = 'Preparing ZIP…';
    try {
      var entries = {};
      var used = {};
      for (var i = 0; i < done.length; i++) {
        var item = done[i];
        var name = item.out.name;
        var key = name.toLowerCase();
        var n = 2;
        while (used[key]) {
          var dot = name.lastIndexOf('.');
          name = name.slice(0, dot) + '-' + n + name.slice(dot);
          key = name.toLowerCase();
          n++;
        }
        used[key] = true;
        entries[name] = await readBlob(item.out.blob);
      }
      if (!window.fflate) throw new Error('The ZIP library did not load. Reload the page and try again.');
      var zip = window.fflate.zipSync(entries, { level: 0 });
      if (state.zipUrl) URL.revokeObjectURL(state.zipUrl);
      state.zipUrl = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
      var a = document.createElement('a');
      a.href = state.zipUrl;
      a.download = 'optimised-images.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast(done.length + ' images zipped · ' + Core.formatBytes(zip.length));
    } catch (err) {
      errorBox('Could not build the ZIP', err.message || String(err));
    } finally {
      els.zipBtn.textContent = 'Download all (ZIP)';
      renderSummary();
    }
  }

  /* ------------------------------------------------------------------ *
   * wiring
   * ------------------------------------------------------------------ */

  function applySettingsFromUI() {
    state.settings.format = els.formatSeg.querySelector('.is-active').dataset.format;
    state.settings.quality = Core.clampQuality(els.qualityRange.value);
    state.settings.resize = els.resizeMode.value;
    state.settings.maxSide = parseInt(els.maxSide.value, 10) || 0;
    state.settings.width = parseInt(els.widthInput.value, 10) || 0;
    state.settings.height = parseInt(els.heightInput.value, 10) || 0;
    state.settings.suffix = els.suffix.value;

    els.qualityValue.textContent = state.settings.quality;
    els.qualityRow.hidden = state.settings.format === 'png';
    els.maxSideRow.hidden = state.settings.resize !== 'longest';
    els.exactRow.hidden = state.settings.resize !== 'exact';

    els.maxSideChips && $$('[data-maxside]', els.maxSideChips).forEach(function (chip) {
      chip.classList.toggle('is-on', parseInt(chip.dataset.maxside, 10) === state.settings.maxSide);
    });
    $$('[data-exact]').forEach(function (chip) {
      var parts = chip.dataset.exact.split('x');
      chip.classList.toggle('is-on', parseInt(parts[0], 10) === state.settings.width && parseInt(parts[1], 10) === state.settings.height);
    });
  }

  function reprocessAll() {
    state.generation++;
    state.items.forEach(function (item) {
      if (item.out && item.out.url) URL.revokeObjectURL(item.out.url);
      item.out = null;
      item.status = 'waiting';
      item.error = '';
    });
    render();
    scheduleProcessing(350);
  }

  function init() {
    els = {
      dropzone: $('#dropzone'),
      fileInput: $('#fileInput'),
      pickBtn: $('#pickBtn'),
      addMoreBtn: $('#addMoreBtn'),
      clearBtn: $('#clearBtn'),
      listCard: $('#listCard'),
      imgList: $('#imgList'),
      summary: $('#summary'),
      sumBefore: $('#sumBefore'),
      sumAfter: $('#sumAfter'),
      sumSaved: $('#sumSaved'),
      sumCount: $('#sumCount'),
      progress: $('#progress'),
      zipBtn: $('#zipBtn'),
      formatSeg: $('#formatSeg'),
      qualityRange: $('#qualityRange'),
      qualityValue: $('#qualityValue'),
      qualityRow: $('#qualityRow'),
      resizeMode: $('#resizeMode'),
      maxSide: $('#maxSide'),
      maxSideRow: $('#maxSideRow'),
      maxSideChips: $('#maxSideChips'),
      widthInput: $('#widthInput'),
      heightInput: $('#heightInput'),
      exactRow: $('#exactRow'),
      suffix: $('#suffix'),
      error: $('#errorBox')
    };

    if (!window.ImageCore) {
      errorBox('The image engine did not load', 'Reload the page. If it keeps happening, an extension may be blocking scripts from this site.');
      return;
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
      addFiles(els.fileInput.files);
      els.fileInput.value = '';
    });
    els.addMoreBtn.addEventListener('click', function () { els.fileInput.click(); });
    els.clearBtn.addEventListener('click', clearAll);
    els.zipBtn.addEventListener('click', downloadAll);

    var dz = els.dropzone;
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); dz.classList.add('is-over'); });
    });
    ['dragleave', 'dragend'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { if (e.target === dz) dz.classList.remove('is-over'); });
    });
    dz.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      dz.classList.remove('is-over');
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      if (dz.contains(e.target)) return;
      e.preventDefault();
    });

    $$('.seg-btn', els.formatSeg).forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('.seg-btn', els.formatSeg).forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-pressed', 'false'); });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
        applySettingsFromUI();
        reprocessAll();
      });
    });

    els.qualityRange.addEventListener('input', function () {
      els.qualityValue.textContent = els.qualityRange.value;
    });
    els.qualityRange.addEventListener('change', function () {
      applySettingsFromUI();
      reprocessAll();
    });

    els.resizeMode.addEventListener('change', function () {
      applySettingsFromUI();
      reprocessAll();
    });
    [els.maxSide, els.widthInput, els.heightInput].forEach(function (input) {
      input.addEventListener('change', function () { applySettingsFromUI(); reprocessAll(); });
    });
    $$('[data-maxside]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        els.resizeMode.value = 'longest';
        els.maxSide.value = chip.dataset.maxside;
        applySettingsFromUI();
        reprocessAll();
      });
    });
    $$('[data-exact]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var parts = chip.dataset.exact.split('x');
        els.resizeMode.value = 'exact';
        els.widthInput.value = parts[0];
        els.heightInput.value = parts[1];
        applySettingsFromUI();
        reprocessAll();
      });
    });
    els.suffix.addEventListener('input', function () { applySettingsFromUI(); });
    els.suffix.addEventListener('change', function () { reprocessAll(); });

    applySettingsFromUI();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
