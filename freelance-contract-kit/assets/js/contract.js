/*!
 * contract.js — the form, the preview, the storage. All document text comes
 * from contract-core.js, so what you see is what the test runner checks.
 */
(function () {
  'use strict';

  var C = window.CCTCore;
  var CFG = window.WEBTOOL_CONFIG || {};
  var KEY = 'cct.draft.v1';

  var $ = function (id) { return document.getElementById(id); };
  var state = null;
  var saveTimer = null;

  /* ---------------------------------------------------------------- state */
  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return C.defaults();
      var saved = JSON.parse(raw);
      var base = C.defaults();
      ['provider', 'client', 'project', 'nda'].forEach(function (group) {
        if (saved[group]) {
          Object.keys(base[group]).forEach(function (k) {
            if (saved[group][k] !== undefined) base[group][k] = saved[group][k];
          });
        }
      });
      if (saved.doc === 'nda' || saved.doc === 'contract') base.doc = saved.doc;
      if (saved.paper === 'a4' || saved.paper === 'letter') base.paper = saved.paper;
      return base;
    } catch (e) {
      return C.defaults();
    }
  }

  function getPath(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  }

  function setPath(obj, path, value) {
    var parts = path.split('.');
    var last = parts.pop();
    var target = parts.reduce(function (o, k) { return o[k] = o[k] || {}; }, obj);
    target[last] = value;
  }

  function setSaveState(text) {
    var el = $('saveState');
    if (el) el.textContent = text;
  }

  function save(immediate) {
    clearTimeout(saveTimer);
    var write = function () {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(state));
        setSaveState('Saved on this device');
      } catch (e) {
        setSaveState('Could not save — storage is blocked');
      }
    };
    if (immediate) write();
    else {
      setSaveState('Saving…');
      saveTimer = setTimeout(write, 400);
    }
  }

  /* ---------------------------------------------------------------- render */
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function numberWord(n) {
    return String(n);
  }

  function renderSheet(doc) {
    var label = $('sheetLabel');
    var title = $('sheetTitle');
    var subtitle = $('sheetSubtitle');
    var ref = $('sheetRef');
    var body = $('sheetBody');
    var sign = $('sheetSign');
    if (!body) return;

    if (label) label.textContent = doc.meta.docLabel;
    if (title) title.textContent = doc.meta.title;
    if (subtitle) subtitle.textContent = doc.meta.subtitle;
    if (ref) ref.textContent = doc.meta.reference;

    body.innerHTML = '';
    doc.sections.forEach(function (section, i) {
      var block = el('section', 'clause');
      var head = el('h3', null, (i + 1) + '. ' + section.title);
      block.appendChild(head);
      section.body.forEach(function (b) {
        block.appendChild(el('p', null, b.text));
      });
      body.appendChild(block);
    });

    if (sign) {
      sign.innerHTML = '';
      var table = el('div', 'sign-grid');
      [doc.signature.left, doc.signature.right].forEach(function (party) {
        var card = el('div', 'sign-card');
        card.appendChild(el('div', 'sign-role', party.role));
        card.appendChild(el('div', 'sign-name', party.name));
        party.lines.forEach(function (line) {
          card.appendChild(el('div', 'sign-line', line + ' ____________________________'));
        });
        table.appendChild(card);
      });
      sign.appendChild(table);
    }
  }

  function renderWarnings(doc) {
    var box = $('warnList');
    if (!box) return;
    var list = C.warnings(state);
    box.innerHTML = '';
    if (!list.length) {
      box.appendChild(el('p', 'warn-ok', 'Everything the document needs is filled in.'));
      return;
    }
    list.forEach(function (text) {
      box.appendChild(el('p', 'warn-item', text));
    });
  }

  function renderFeeStrip(doc) {
    var strip = $('feeStrip');
    if (!strip) return;
    if (doc.kind !== 'contract') {
      strip.hidden = true;
      return;
    }
    strip.hidden = false;
    var fee = $('feeTotal');
    var dep = $('feeDeposit');
    var bal = $('feeBalance');
    if (fee) fee.textContent = doc.meta.fee;
    if (dep) dep.textContent = doc.meta.deposit;
    if (bal) bal.textContent = doc.meta.balance;
  }

  function render() {
    var doc = C.build(state);
    renderSheet(doc);
    renderWarnings(doc);
    renderFeeStrip(doc);
    applyPaper();
    syncDocTabs();
    queueFit();
  }

  function fitPreview() {
    var frame = document.querySelector('.preview-frame');
    var scaler = $('sheetScaler');
    var sheet = $('sheetDoc');
    if (!frame || !scaler || !sheet) return;
    var width = frame.clientWidth || 0;
    var height = sheet.offsetHeight || 0;
    if (!width || !height) return;
    var scale = Math.min(1, (width - 6) / 794);
    sheet.style.transform = 'scale(' + scale + ')';
    sheet.style.transformOrigin = 'top left';
    scaler.style.height = Math.round(height * scale) + 'px';
  }

  var fitTimer = null;
  function queueFit() {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitPreview, 60);
  }

  function applyPaper() {
    var sheet = $('sheetDoc');
    if (sheet) sheet.className = 'sheet paper-' + (state.paper || 'a4');
    var rule = $('pageRule');
    if (rule) rule.textContent = '@page { size: ' + (state.paper === 'letter' ? 'letter' : 'A4') + '; margin: 18mm 16mm; }';
  }

  function syncDocTabs() {
    var buttons = document.querySelectorAll('[data-doc]');
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute('data-doc') === state.doc;
      buttons[i].className = 'seg-btn' + (on ? ' is-active' : '');
      buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var groups = document.querySelectorAll('[data-when]');
    for (var j = 0; j < groups.length; j++) {
      groups[j].hidden = groups[j].getAttribute('data-when') !== state.doc;
    }
  }

  /* ---------------------------------------------------------------- form */
  function hydrate() {
    var fields = document.querySelectorAll('[data-field]');
    for (var i = 0; i < fields.length; i++) {
      var path = fields[i].getAttribute('data-field');
      var value = getPath(state, path);
      if (value === undefined || value === null) value = '';
      fields[i].value = String(value);
      if (fields[i].tagName === 'SELECT') {
        fields[i].value = String(value);
      }
    }
  }

  function bindForm() {
    var fields = document.querySelectorAll('[data-field]');
    for (var i = 0; i < fields.length; i++) {
      (function (field) {
        var path = field.getAttribute('data-field');
        var isNumber = field.getAttribute('type') === 'number' || field.tagName === 'SELECT' && field.getAttribute('data-num') === 'true';
        var handler = function () {
          var raw = field.value;
          var value = raw;
          if (isNumber) value = raw === '' ? '' : Number(raw);
          setPath(state, path, value);
          save(false);
          render();
        };
        field.addEventListener('input', handler);
        field.addEventListener('change', handler);
      })(fields[i]);
    }

    var docs = document.querySelectorAll('[data-doc]');
    for (var d = 0; d < docs.length; d++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          state.doc = btn.getAttribute('data-doc');
          save(true);
          render();
          if (window.CCT && window.CCT.toast) {
            window.CCT.toast(state.doc === 'nda' ? 'NDA selected' : 'Services agreement selected');
          }
        });
      })(docs[d]);
    }

    var papers = document.querySelectorAll('[data-paper]');
    for (var p = 0; p < papers.length; p++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          state.paper = btn.getAttribute('data-paper');
          var all = document.querySelectorAll('[data-paper]');
          for (var k = 0; k < all.length; k++) {
            all[k].className = 'seg-btn' + (all[k].getAttribute('data-paper') === state.paper ? ' is-active' : '');
          }
          save(true);
          render();
        });
      })(papers[p]);
    }

    var printBtn = $('printBtn');
    if (printBtn) printBtn.addEventListener('click', function () { window.print(); });

    var copyBtn = $('copyBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var text = C.plainText(C.build(state), state);
        var done = function (ok) {
          if (window.CCT && window.CCT.toast) {
            window.CCT.toast(ok ? 'Document copied as text' : 'Copy failed — select the text instead');
          }
        };
        if (window.CCT && window.CCT.copy) {
          window.CCT.copy(text).then(done, function () { done(false); });
        } else {
          done(false);
        }
      });
    }

    var dlBtn = $('downloadBtn');
    if (dlBtn) {
      dlBtn.addEventListener('click', function () {
        var text = C.plainText(C.build(state), state);
        try {
          var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = (state.doc === 'nda' ? 'nda' : 'services-agreement') + '-' + (state.client.company || 'draft')
            .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.txt';
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
          if (window.CCT && window.CCT.toast) window.CCT.toast('Text file downloaded — paste it into Word or Docs');
        } catch (e) {
          if (window.CCT && window.CCT.toast) window.CCT.toast('Download blocked — use Print → Save as PDF');
        }
      });
    }

    var resetBtn = $('resetBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (!window.confirm('Clear every field? The saved draft on this device will be replaced.')) return;
        state = C.defaults();
        try { window.localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
        hydrate();
        render();
        setSaveState('Fields cleared');
        if (window.CCT && window.CCT.toast) window.CCT.toast('Fields cleared');
      });
    }
  }

  /* ---------------------------------------------------------------- init */
  function init() {
    var form = $('docForm');
    if (!form) return;
    state = load();
    hydrate();
    bindForm();
    render();
    save(true);
    window.addEventListener('resize', queueFit);
    window.addEventListener('beforeprint', fitPreview);
    window.addEventListener('afterprint', queueFit);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.CCTContract = {
    getState: function () { return state; },
    render: render,
    set: function (path, value) { setPath(state, path, value); render(); },
    document: function () { return C.build(state); }
  };
})();
