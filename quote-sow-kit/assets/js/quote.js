/*!
 * quote.js — the quote + SOW generator UI.
 * One project record, two printable documents. All state lives in this browser.
 */
(function () {
  'use strict';

  var C = window.QCKCalc;
  var CFG = window.WEBTOOL_CONFIG || {};
  var KEY = 'qck.project.v1';
  var CKEY = 'qck.counters.v1';

  var $ = function (id) { return document.getElementById(id); };
  var state = null;
  var saveTimer = null;

  /* ---------------- helpers ---------------- */

  function todayISO(offsetDays) {
    var d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function money(amount) {
    return C.formatMoney(amount, state.quote.currency);
  }

  function lines(text) {
    return String(text || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function pctText(v) {
    var n = C.num(v);
    return C.formatNumber(n, n % 1 ? 2 : 0) + ' %';
  }

  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : (many || one + 's'));
  }

  function nextNumber(prefix) {
    var counters = {};
    try { counters = JSON.parse(localStorage.getItem(CKEY) || '{}'); } catch (e) { counters = {}; }
    var year = String(new Date().getFullYear());
    var k = prefix + '-' + year;
    var n = (Number(counters[k]) || 0) + 1;
    counters[k] = n;
    try { localStorage.setItem(CKEY, JSON.stringify(counters)); } catch (e) { /* private mode */ }
    return k + '-' + String(n).padStart(3, '0');
  }

  function seedCounter(number) {
    var m = /^(.*)-(\d{3,})$/.exec(String(number || ''));
    if (!m) return;
    var counters = {};
    try { counters = JSON.parse(localStorage.getItem(CKEY) || '{}'); } catch (e) { counters = {}; }
    var n = Number(m[2]) || 0;
    if (!counters[m[1]] || counters[m[1]] < n) {
      counters[m[1]] = n;
      try { localStorage.setItem(CKEY, JSON.stringify(counters)); } catch (e) { /* ignore */ }
    }
  }

  var KILL_FEE_DEFAULT = 'The deposit is non-refundable; work completed to date is billed at the rates above.';
  var IP_DEFAULT = 'Full ownership of the final deliverables transfers to the client when the final invoice is paid in full. Pre-existing tools, libraries and working files remain the provider\'s.';

  function defaultMilestones() {
    return [
      { name: 'Deposit', percent: 50, trigger: 'On signing this SOW', date: '' },
      { name: 'Final delivery', percent: 50, trigger: 'On approval of the final deliverable', date: '' }
    ];
  }

  function qtyText(q) {
    var n = C.num(q);
    if (!n) return '0';
    return Number.isInteger(n) ? String(n) : String(C.round(n, 2));
  }

  /** baseState(false) builds the merge target for a saved draft without
   *  burning document numbers on every page load. */
  function baseState(withNumbers) {
    return {
      doc: 'quote',
      template: 'studio',
      paper: 'a4',
      project: { title: '', client: '', clientEmail: '', clientAddress: '' },
      biz: { name: '', email: '', address: '' },
      quote: {
        number: withNumbers ? nextNumber('QT') : '',
        issue: todayISO(0),
        validDays: CFG.defaultValidDays || 30,
        currency: CFG.defaultCurrency || 'USD',
        taxLabel: CFG.defaultTaxLabel || 'VAT',
        taxRate: CFG.defaultTaxRate || 0,
        discountType: 'none',
        discountValue: 0,
        notes: '',
        showSchedule: true,
        items: [{ desc: '', detail: '', qty: 1, rate: '' }]
      },
      schedule: defaultMilestones(),
      sow: {
        number: withNumbers ? nextNumber('SOW') : '',
        start: todayISO(0),
        weeks: 6,
        objective: '',
        deliverables: '',
        exclusions: '',
        responsibilities: '',
        revisions: CFG.defaultRevisionRounds || 2,
        extraRate: '',
        acceptDays: 5,
        deliveryNote: '',
        paymentDays: String(CFG.defaultPaymentDays || 14),
        killFee: KILL_FEE_DEFAULT,
        ipTerms: IP_DEFAULT,
        keepConfidential: true,
        noticeDays: 14,
        law: '',
        notes: ''
      }
    };
  }

  function defaultState() {
    return baseState(true);
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) return null;
    try {
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return null;
      var base = baseState(false);
      var merged = Object.assign({}, base, s);
      merged.project = Object.assign({}, base.project, s.project || {});
      merged.biz = Object.assign({}, base.biz, s.biz || {});
      merged.quote = Object.assign({}, base.quote, s.quote || {});
      merged.sow = Object.assign({}, base.sow, s.sow || {});
      if (!Array.isArray(merged.quote.items) || !merged.quote.items.length) merged.quote.items = base.quote.items;
      if (!Array.isArray(merged.schedule) || !merged.schedule.length) merged.schedule = base.schedule;
      if (merged.quote.number) seedCounter(merged.quote.number);
      if (merged.sow.number) seedCounter(merged.sow.number);
      if (!merged.quote.number) merged.quote.number = nextNumber('QT');
      if (!merged.sow.number) merged.sow.number = nextNumber('SOW');
      return merged;
    } catch (e) {
      return null;
    }
  }

  function setPath(obj, path, value) {
    var parts = path.split('.');
    var cur = obj;
    for (var i = 0; i < parts.length - 1; i++) cur = cur[parts[i]] = cur[parts[i]] || {};
    cur[parts[parts.length - 1]] = value;
  }

  function getPath(obj, path) {
    var parts = path.split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return '';
      cur = cur[parts[i]];
    }
    return cur == null ? '' : cur;
  }

  /* ---------------- derived numbers ---------------- */

  function totals() {
    return C.computeQuote(state.quote.items, {
      discountType: state.quote.discountType,
      discountValue: state.quote.discountValue,
      taxRate: state.quote.taxRate
    });
  }

  function schedule() {
    return C.computeSchedule(totals().total, state.schedule);
  }

  function validUntil() {
    return C.addDays(state.quote.issue, state.quote.validDays);
  }

  function endDate() {
    return C.addWeeks(state.sow.start, state.sow.weeks);
  }

  function paymentTermsLabel() {
    var d = Number(state.sow.paymentDays);
    if (!d) return 'due on receipt';
    return 'Net ' + d;
  }

  function taxLabel() {
    return state.quote.taxLabel === 'None' ? '' : (state.quote.taxLabel || 'Tax');
  }

  /* ---------------- persistence ---------------- */

  function setSaveState(text) {
    var el = $('saveState');
    if (el) el.textContent = text;
  }

  function save(immediate) {
    setSaveState('Saving…');
    clearTimeout(saveTimer);
    var run = function () {
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
        var t = new Date();
        setSaveState('Saved ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'));
      } catch (e) {
        setSaveState('Not saved (storage full)');
      }
    };
    if (immediate) run();
    else saveTimer = setTimeout(run, 450);
  }

  /* ---------------- form ---------------- */

  function hydrateForm() {
    var els = document.querySelectorAll('[data-field]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var path = el.getAttribute('data-field');
      var val = getPath(state, path);
      if (el.type === 'checkbox') el.checked = !!val;
      else el.value = val == null ? '' : String(val);
    }
    document.querySelectorAll('[data-template]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-template') === state.template);
    });
    document.querySelectorAll('[data-paper]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-paper') === state.paper);
    });
    document.querySelectorAll('[data-doc]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-doc') === state.doc);
    });
  }

  function applyDoc() {
    var q = $('sheetQuote');
    var s = $('sheetSow');
    if (q) q.hidden = state.doc !== 'quote';
    if (s) s.hidden = state.doc !== 'sow';
    var label = $('printLabel');
    if (label) label.textContent = 'Print';
    var btn = $('printBtn');
    if (btn) {
      btn.setAttribute('aria-label', state.doc === 'sow' ? 'Print the scope of work' : 'Print the quote');
      btn.setAttribute('title', state.doc === 'sow' ? 'Print the scope of work' : 'Print the quote');
    }
    document.querySelectorAll('[data-doc]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-doc') === state.doc);
    });
  }

  function bindForm() {
    document.querySelectorAll('[data-field]').forEach(function (el) {
      var path = el.getAttribute('data-field');
      var handler = function () {
        var v = el.type === 'checkbox' ? el.checked : el.value;
        setPath(state, path, v);
        if (path === 'quote.number' && v) seedCounter(v);
        if (path === 'sow.number' && v) seedCounter(v);
        if (path === 'doc') applyDoc();
        render();
        save();
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });

    var form = $('projectForm');
    if (form) form.addEventListener('submit', function (e) { if (e && e.preventDefault) e.preventDefault(); });

    document.querySelectorAll('[data-doc]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.doc = b.getAttribute('data-doc');
        applyDoc();
        render();
        save();
      });
    });

    document.querySelectorAll('[data-template]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.template = b.getAttribute('data-template');
        document.querySelectorAll('[data-template]').forEach(function (o) { o.classList.toggle('is-active', o === b); });
        render();
        save();
      });
    });

    document.querySelectorAll('[data-paper]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.paper = b.getAttribute('data-paper');
        document.querySelectorAll('[data-paper]').forEach(function (o) { o.classList.toggle('is-active', o === b); });
        applyPaper();
        render();
        save();
      });
    });

    $('printBtn').addEventListener('click', function () { window.print(); });

    $('copyBtn').addEventListener('click', function () {
      var text = state.doc === 'sow' ? sowText() : quoteText();
      var done = function (ok) {
        if (window.QCK && window.QCK.toast) {
          window.QCK.toast(ok ? (state.doc === 'sow' ? 'SOW copied as text' : 'Quote copied as text') : 'Copy failed — select the text instead');
        }
      };
      if (window.QCK && window.QCK.copy) {
        var p = window.QCK.copy(text);
        if (p && p.then) p.then(done); else done(true);
      } else {
        done(false);
      }
    });

    $('addItem').addEventListener('click', function () {
      state.quote.items.push({ desc: '', detail: '', qty: 1, rate: '' });
      renderItems();
      render();
      save();
      focusLast('#itemRows .item-row', '.i-desc');
    });

    $('addMs').addEventListener('click', function () {
      state.schedule.push({ name: '', percent: 0, trigger: '', date: '' });
      renderMilestones();
      render();
      save();
      focusLast('#msRows .ms-row', '.ms-name');
    });

    $('fillBtn').addEventListener('click', function () {
      state.schedule = C.fillToHundred(state.schedule);
      renderMilestones();
      render();
      save();
      if (window.QCK && window.QCK.toast) window.QCK.toast('Remaining share moved to the last milestone');
    });

    document.querySelectorAll('[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var preset = b.getAttribute('data-preset');
        state.schedule = presetMilestones(preset);
        renderMilestones();
        render();
        save();
      });
    });

    $('resetBtn').addEventListener('click', function () {
      if (!window.confirm('Clear every field? The saved draft on this device will be replaced.')) return;
      state = defaultState();
      hydrateForm();
      renderItems();
      renderMilestones();
      applyPaper();
      applyDoc();
      render();
      save(true);
      if (window.QCK && window.QCK.toast) window.QCK.toast('Fields cleared');
    });

    $('newBtn').addEventListener('click', function () {
      var keepBiz = state.biz;
      var next = defaultState();
      next.biz = keepBiz;
      next.template = state.template;
      next.paper = state.paper;
      next.doc = state.doc;
      next.quote.currency = state.quote.currency;
      next.quote.taxLabel = state.quote.taxLabel;
      next.quote.taxRate = state.quote.taxRate;
      next.quote.validDays = state.quote.validDays;
      next.sow.paymentDays = state.sow.paymentDays;
      next.sow.ipTerms = state.sow.ipTerms;
      next.sow.killFee = state.sow.killFee;
      next.sow.law = state.sow.law;
      next.sow.revisions = state.sow.revisions;
      state = next;
      hydrateForm();
      renderItems();
      renderMilestones();
      render();
      save(true);
      if (window.QCK && window.QCK.toast) window.QCK.toast('New project ' + state.quote.number);
    });
  }

  function focusLast(rootSel, fieldSel) {
    var rows = document.querySelectorAll(rootSel);
    var last = rows[rows.length - 1];
    if (!last) return;
    var f = last.querySelector(fieldSel);
    if (f && f.focus) f.focus();
  }

  function presetMilestones(name) {
    if (name === '30-40-30') {
      return [
        { name: 'Kick-off', percent: 30, trigger: 'On signing this SOW', date: '' },
        { name: 'Midpoint', percent: 40, trigger: 'On approval of the design direction', date: '' },
        { name: 'Final delivery', percent: 30, trigger: 'On handover and approval', date: '' }
      ];
    }
    if (name === 'monthly3') {
      return [
        { name: 'Month 1', percent: 34, trigger: 'In advance, first week of the month', date: '' },
        { name: 'Month 2', percent: 33, trigger: 'In advance, first week of the month', date: '' },
        { name: 'Month 3', percent: 33, trigger: 'In advance, first week of the month', date: '' }
      ];
    }
    if (name === '100') {
      return [{ name: 'Full payment', percent: 100, trigger: 'On delivery and approval', date: '' }];
    }
    return defaultMilestones();
  }

  /* ---------------- editor: line items ---------------- */

  function renderItems() {
    var host = $('itemRows');
    if (!host) return;
    host.innerHTML = '';
    state.quote.items.forEach(function (item, idx) {
      var row = document.createElement('div');
      row.className = 'item-row';
      row.setAttribute('data-idx', String(idx));

      var desc = document.createElement('input');
      desc.className = 'input i-desc';
      desc.type = 'text';
      desc.placeholder = idx === 0 ? 'Homepage and four inner pages' : 'Another deliverable';
      desc.value = item.desc || '';
      desc.setAttribute('aria-label', 'Line ' + (idx + 1) + ' deliverable');
      desc.addEventListener('input', function () {
        state.quote.items[idx].desc = desc.value;
        render();
        save();
      });

      var qty = document.createElement('input');
      qty.className = 'input input-num i-qty';
      qty.type = 'number';
      qty.min = '0';
      qty.step = 'any';
      qty.value = item.qty === '' || item.qty == null ? '' : item.qty;
      qty.setAttribute('aria-label', 'Line ' + (idx + 1) + ' quantity');
      qty.addEventListener('input', function () {
        state.quote.items[idx].qty = qty.value;
        syncItemAmounts();
        render();
        save();
      });

      var rate = document.createElement('input');
      rate.className = 'input input-num i-price';
      rate.type = 'number';
      rate.min = '0';
      rate.step = '0.01';
      rate.placeholder = '0.00';
      rate.value = item.rate === '' || item.rate == null ? '' : item.rate;
      rate.setAttribute('aria-label', 'Line ' + (idx + 1) + ' rate');
      rate.addEventListener('input', function () {
        state.quote.items[idx].rate = rate.value;
        syncItemAmounts();
        render();
        save();
      });

      var amount = document.createElement('div');
      amount.className = 'amount i-amount';
      amount.textContent = money(C.round(C.num(item.qty) * C.num(item.rate), 2));

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-btn i-del';
      del.setAttribute('aria-label', 'Remove line ' + (idx + 1));
      del.innerHTML = '&times;';
      del.addEventListener('click', function () {
        state.quote.items.splice(idx, 1);
        if (!state.quote.items.length) state.quote.items.push({ desc: '', detail: '', qty: 1, rate: '' });
        renderItems();
        render();
        save();
      });

      var detail = document.createElement('input');
      detail.className = 'input i-detail';
      detail.type = 'text';
      detail.placeholder = 'What is included — e.g. 3 concepts, 2 revision rounds, CMS setup';
      detail.value = item.detail || '';
      detail.setAttribute('aria-label', 'Line ' + (idx + 1) + ' detail');
      detail.addEventListener('input', function () {
        state.quote.items[idx].detail = detail.value;
        render();
        save();
      });

      row.appendChild(desc);
      row.appendChild(qty);
      row.appendChild(rate);
      row.appendChild(amount);
      row.appendChild(del);
      row.appendChild(detail);
      host.appendChild(row);
    });
  }

  function syncItemAmounts() {
    var rows = document.querySelectorAll('#itemRows .item-row');
    for (var i = 0; i < rows.length; i++) {
      var item = state.quote.items[i];
      if (!item) continue;
      var cell = rows[i].querySelector('.i-amount');
      if (cell) cell.textContent = money(C.round(C.num(item.qty) * C.num(item.rate), 2));
    }
  }

  /* ---------------- editor: milestones ---------------- */

  function renderMilestones() {
    var host = $('msRows');
    if (!host) return;
    host.innerHTML = '';
    state.schedule.forEach(function (ms, idx) {
      var row = document.createElement('div');
      row.className = 'ms-row';
      row.setAttribute('data-idx', String(idx));

      var name = document.createElement('input');
      name.className = 'input ms-name';
      name.type = 'text';
      name.placeholder = idx === 0 ? 'Deposit' : 'Milestone name';
      name.value = ms.name || '';
      name.setAttribute('aria-label', 'Milestone ' + (idx + 1) + ' name');
      name.addEventListener('input', function () {
        state.schedule[idx].name = name.value;
        render();
        save();
      });

      var wrap = document.createElement('div');
      wrap.className = 'ms-pct-wrap';
      var pct = document.createElement('input');
      pct.className = 'input input-num ms-pct';
      pct.type = 'number';
      pct.min = '0';
      pct.max = '100';
      pct.step = 'any';
      pct.value = ms.percent === '' || ms.percent == null ? '' : ms.percent;
      pct.setAttribute('aria-label', 'Milestone ' + (idx + 1) + ' share in percent');
      pct.addEventListener('input', function () {
        state.schedule[idx].percent = pct.value;
        syncMilestoneAmounts();
        render();
        save();
      });
      wrap.appendChild(pct);

      var amount = document.createElement('div');
      amount.className = 'ms-amount';

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-btn i-del';
      del.setAttribute('aria-label', 'Remove milestone ' + (idx + 1));
      del.innerHTML = '&times;';
      del.addEventListener('click', function () {
        state.schedule.splice(idx, 1);
        if (!state.schedule.length) state.schedule = defaultMilestones();
        renderMilestones();
        render();
        save();
      });

      var trigger = document.createElement('input');
      trigger.className = 'input ms-trigger';
      trigger.type = 'text';
      trigger.placeholder = 'When this payment is due — On signing, On approval, Monthly in advance…';
      trigger.value = ms.trigger || '';
      trigger.setAttribute('aria-label', 'Milestone ' + (idx + 1) + ' trigger');
      trigger.addEventListener('input', function () {
        state.schedule[idx].trigger = trigger.value;
        render();
        save();
      });

      row.appendChild(name);
      row.appendChild(wrap);
      row.appendChild(amount);
      row.appendChild(del);
      row.appendChild(trigger);
      host.appendChild(row);
    });
    syncMilestoneAmounts();
  }

  function syncMilestoneAmounts() {
    var s = schedule();
    var rows = document.querySelectorAll('#msRows .ms-row');
    for (var i = 0; i < rows.length; i++) {
      var cell = rows[i].querySelector('.ms-amount');
      if (cell && s.rows[i]) cell.textContent = money(s.rows[i].amount);
    }
    var status = $('msStatus');
    if (status) {
      if (s.balanced) {
        status.className = 'status-line is-ok';
        status.textContent = 'Milestones add up to 100 % — ' + money(s.total) + ' in ' + plural(s.rows.length, 'payment') + '.';
      } else {
        status.className = 'status-line is-warn';
        status.textContent = s.percentTotal < 100
          ? 'Milestones add up to ' + pctText(s.percentTotal) + ' — ' + pctText(s.unallocatedPercent) + ' (' + money(s.unallocatedAmount) + ') is unallocated.'
          : 'Milestones add up to ' + pctText(s.percentTotal) + ' — that is more than the project total.';
      }
    }
  }

  /* ---------------- render helpers ---------------- */

  function setText(el, value, placeholder) {
    if (!el) return;
    var v = (value == null ? '' : String(value)).trim();
    el.textContent = v || (placeholder || '');
    el.classList.toggle('is-empty', !v);
  }

  function fillList(el, items, placeholder) {
    if (!el) return;
    el.innerHTML = '';
    var list = items || [];
    if (!list.length) {
      var li0 = document.createElement('li');
      li0.className = 'is-empty';
      li0.textContent = placeholder;
      el.appendChild(li0);
      return;
    }
    for (var i = 0; i < list.length; i++) {
      var li = document.createElement('li');
      li.textContent = list[i];
      el.appendChild(li);
    }
  }

  function visibleSections() {
    return document.querySelectorAll('.sow-section');
  }

  function renumberSow() {
    var sections = visibleSections();
    var n = 0;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].hidden) continue;
      n += 1;
      var num = sections[i].querySelector('.num');
      if (num) num.textContent = n + '.';
    }
  }

  /* ---------------- quote preview ---------------- */

  function renderQuote() {
    var d = state;
    var t = totals();
    var s = schedule();

    setText($('qvBizName'), d.biz.name, 'Your business name');
    setText($('qvBizLines'), [d.biz.address, d.biz.email].filter(Boolean).join('\n'), 'Address and email');
    setText($('qvNumber'), d.quote.number, 'QT-0001');
    setText($('qvIssued'), C.prettyDate(d.quote.issue) || '—');
    setText($('qvValid'), C.prettyDate(validUntil()) || '—');
    setText($('qvClientName'), d.project.client, 'Client name');
    setText($('qvClientLines'), [d.project.clientEmail, d.project.clientAddress].filter(Boolean).join('\n'), 'Client email and address');
    setText($('qvProject'), d.project.title, 'Project title');

    // monogram
    var logo = $('qvLogo');
    if (logo) {
      var initials = d.biz.name
        ? d.biz.name.trim().split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase()
        : 'QS';
      logo.textContent = initials || 'QS';
    }

    // items
    var tbody = $('qvItems');
    if (tbody) {
      tbody.innerHTML = '';
      d.quote.items.forEach(function (item, i) {
        var tr = document.createElement('tr');
        var td1 = document.createElement('td');
        td1.className = 'desc';
        var label = (item.desc || '').trim() || (i === 0 ? 'Describe what you deliver' : '');
        td1.textContent = label;
        if (!(item.desc || '').trim()) td1.classList.add('is-empty');
        var detail = (item.detail || '').trim();
        if (detail) {
          var span = document.createElement('div');
          span.className = 'detail';
          span.textContent = detail;
          td1.appendChild(span);
        }
        var td2 = document.createElement('td');
        td2.className = 'num';
        td2.textContent = qtyText(item.qty);
        var td3 = document.createElement('td');
        td3.className = 'num';
        td3.textContent = money(C.num(item.rate));
        var td4 = document.createElement('td');
        td4.className = 'num';
        td4.textContent = money(t.lineAmounts[i]);
        tr.appendChild(td1);
        tr.appendChild(td2);
        tr.appendChild(td3);
        tr.appendChild(td4);
        tbody.appendChild(tr);
      });
    }

    setText($('qvSubtotal'), money(t.subtotal));
    var discRow = $('qvDiscountRow');
    if (discRow) {
      if (t.discount > 0) {
        discRow.hidden = false;
        $('qvDiscountLabel').textContent = d.quote.discountType === 'percent'
          ? 'Discount (' + C.num(d.quote.discountValue) + '%)'
          : 'Discount';
        setText($('qvDiscount'), '−' + money(t.discount));
      } else {
        discRow.hidden = true;
      }
    }
    var label = taxLabel();
    if ($('qvTaxLabel')) {
      $('qvTaxLabel').textContent = label ? label + ' ' + C.num(d.quote.taxRate) + '%' : 'Tax not charged';
    }
    setText($('qvTax'), money(t.tax));
    setText($('qvTotal'), money(t.total));

    // payment schedule on the quote
    var wrap = $('qvScheduleWrap');
    var show = !!d.quote.showSchedule && s.rows.length > 0;
    if (wrap) wrap.hidden = !show;
    if (show) {
      var body = $('qvSchedule');
      if (body) {
        body.innerHTML = '';
        s.rows.forEach(function (row) {
          var tr = document.createElement('tr');
          var c1 = document.createElement('td');
          c1.className = 'desc';
          c1.textContent = row.name || 'Milestone';
          var c2 = document.createElement('td');
          c2.className = 'detail';
          c2.textContent = row.trigger || '';
          var c3 = document.createElement('td');
          c3.className = 'num';
          c3.textContent = pctText(row.percent);
          var c4 = document.createElement('td');
          c4.className = 'num';
          c4.textContent = money(row.amount);
          tr.appendChild(c1); tr.appendChild(c2); tr.appendChild(c3); tr.appendChild(c4);
          body.appendChild(tr);
        });
      }
    }

    var hasNotes = !!(d.quote.notes || '').trim();
    var notesCol = $('qvNotesCol');
    if (notesCol) notesCol.hidden = !hasNotes;
    var notesGrid = $('qvNotesWrap');
    if (notesGrid) notesGrid.classList.toggle('single', !hasNotes);
    setText($('qvNotes'), d.quote.notes, '');

    var deliverableCount = lines(d.sow.deliverables).length;
    var scope = [];
    scope.push('Full scope in ' + (d.sow.number || 'the SOW') + '.');
    scope.push(deliverableCount ? plural(deliverableCount, 'deliverable') : 'Deliverables listed in the SOW');
    scope.push(plural(C.num(d.sow.revisions), 'revision round'));
    if (C.num(d.sow.weeks)) scope.push(plural(C.num(d.sow.weeks), 'week') + ' from start');
    setText($('qvScopeSummary'), scope.join(' · '), '');

    var terms = ['Valid ' + plural(C.num(d.quote.validDays), 'day')];
    terms.push('Payment ' + paymentTermsLabel());
    if (label && C.num(d.quote.taxRate) > 0) terms.push(label + ' ' + C.num(d.quote.taxRate) + '% added');
    else terms.push('Tax not included');
    setText($('qvTerms'), terms.join('  ·  '), '');
  }

  /* ---------------- SOW preview ---------------- */

  function revisionsText() {
    var n = C.num(state.sow.revisions);
    var rate = C.num(state.sow.extraRate);
    var days = C.num(state.sow.acceptDays);
    var parts = [];
    if (n > 0) {
      parts.push(plural(n, 'round') + ' of consolidated feedback ' + (n === 1 ? 'is' : 'are') + ' included at each milestone.');
    } else {
      parts.push('No revision rounds are included beyond correction of errors against the agreed brief.');
    }
    parts.push(rate > 0
      ? 'Additional rounds are billed at ' + money(rate) + ' per hour and quoted before any work starts.'
      : 'Additional rounds are quoted at the hourly rate in this agreement before any work starts.');
    if (days > 0) {
      parts.push('The client reviews each delivery within ' + plural(days, 'business day') + '; without written feedback in that window the milestone is accepted.');
    }
    return parts.join(' ');
  }

  function changesText() {
    var notice = C.num(state.sow.noticeDays);
    var parts = [];
    parts.push(notice > 0
      ? 'Either party may end this agreement with ' + plural(notice, 'day') + ' written notice.'
      : 'Either party may end this agreement with written notice.');
    parts.push('If the project stops, ' + String(state.sow.killFee || '').replace(/^./, function (c) { return c.toLowerCase(); }));
    parts.push('Work in progress is invoiced at the milestone amounts above, and any change to the deliverables is agreed in writing before it is started.');
    return parts.join(' ');
  }

  function feeNote() {
    var label = taxLabel();
    var out = [];
    if (label && C.num(state.quote.taxRate) > 0) {
      out.push('All amounts in ' + state.quote.currency + ', with ' + label + ' at ' + C.num(state.quote.taxRate) + '% added where applicable.');
    } else {
      out.push('All amounts in ' + state.quote.currency + ' and exclude tax; any applicable tax is added to the invoice.');
    }
    if ((state.quote.notes || '').trim()) out.push(state.quote.notes.trim());
    return out.join(' ');
  }

  function renderSow() {
    var d = state;
    var s = schedule();
    var t = totals();
    var client = d.project.client || '';

    setText($('svTitle'), d.project.title, 'Project title — what this engagement covers');
    setText($('svSub'), client ? 'Between ' + (d.biz.name || 'the provider') + ' and ' + client : '', '');
    setText($('svNumber'), d.sow.number, 'SOW-0001');
    setText($('svQuoteRef'), d.quote.number, 'QT-0001');
    setText($('svIssued'), C.prettyDate(d.quote.issue) || '—');

    setText($('svClientName'), client, 'Client name');
    setText($('svClientLines'), [d.project.clientEmail, d.project.clientAddress].filter(Boolean).join('\n'), 'Client email and address');
    setText($('svBizName'), d.biz.name, 'Your business name');
    setText($('svBizLines'), [d.biz.email, d.biz.address].filter(Boolean).join('\n'), 'Email and address');

    setText($('svObjective'), d.sow.objective, 'What the client gets and why it matters, in two sentences.');
    fillList($('svDeliverables'), lines(d.sow.deliverables), 'One deliverable per line — something you could hand over and tick off.');
    fillList($('svExclusions'), lines(d.sow.exclusions), 'Anything the price does not cover: copywriting, ads, licences, hosting.');
    fillList($('svResp'), lines(d.sow.responsibilities), 'What you need from the client: assets, access, one decision-maker.');
    setText($('svRevisions'), revisionsText(), '');

    // milestones
    var body = $('svMilestones');
    if (body) {
      body.innerHTML = '';
      s.rows.forEach(function (row) {
        var tr = document.createElement('tr');
        var c1 = document.createElement('td');
        c1.className = 'desc';
        c1.textContent = row.name || 'Milestone';
        var c2 = document.createElement('td');
        c2.className = 'detail';
        c2.textContent = [row.trigger, row.date ? C.prettyDate(row.date) : ''].filter(Boolean).join(' · ');
        var c3 = document.createElement('td');
        c3.className = 'num';
        c3.textContent = C.formatNumber(row.percent, row.percent % 1 ? 2 : 0) + ' %';
        var c4 = document.createElement('td');
        c4.className = 'num';
        c4.textContent = money(row.amount);
        tr.appendChild(c1); tr.appendChild(c2); tr.appendChild(c3); tr.appendChild(c4);
        body.appendChild(tr);
      });
    }
    setText($('svTotal'), money(t.total));

    // fees
    var fee = $('svFeeList');
    if (fee) {
      fee.innerHTML = '';
      var rows = [
        ['Project total', money(t.total)],
        ['Deposit', s.rows.length ? (s.rows[0].name || 'First milestone') + ' — ' + money(s.rows[0].amount) : '—'],
        ['Balance', s.rows.length > 1 ? plural(s.rows.length - 1, 'payment') + ' per the schedule' : '—'],
        ['Payment terms', 'Invoices are payable ' + paymentTermsLabel() + ' from the invoice date.'],
        ['Currency', state.quote.currency]
      ];
      rows.forEach(function (r) {
        var dt = document.createElement('dt');
        dt.textContent = r[0];
        var dd = document.createElement('dd');
        dd.textContent = r[1];
        fee.appendChild(dt);
        fee.appendChild(dd);
      });
    }
    setText($('svFeeNote'), feeNote(), '');

    setText($('svIp'), d.sow.ipTerms, IP_DEFAULT);

    var confid = $('svConfidSection');
    var on = !!d.sow.keepConfidential;
    if (confid) confid.hidden = !on;
    if (on) {
      setText($('svConfid'), 'Each party keeps the other\'s non-public information confidential and uses it only to perform this agreement. This survives the end of the engagement.', '');
    }

    setText($('svChanges'), changesText(), '');

    var lawSection = $('svLawSection');
    var law = (d.sow.law || '').trim();
    if (lawSection) lawSection.hidden = !law;
    if (law) setText($('svLaw'), 'This agreement is governed by the law of ' + law + '.', '');

    var extraSection = $('svExtraSection');
    var extra = (d.sow.notes || '').trim();
    if (extraSection) extraSection.hidden = !extra;
    if (extra) setText($('svExtra'), extra, '');

    renumberSow();

    setText($('svSigClient'), client, 'Client name');
    setText($('svSigClientFor'), client ? 'For ' + client : '', '');
    setText($('svSigProvider'), d.biz.name, 'Your name');
    setText($('svSigProviderFor'), d.biz.email || '', '');

    var timing = [];
    if (d.sow.start) timing.push('Start ' + C.prettyDate(d.sow.start));
    if (C.num(d.sow.weeks)) timing.push(plural(C.num(d.sow.weeks), 'week'));
    if (d.sow.start && C.num(d.sow.weeks)) timing.push('target ' + C.prettyDate(endDate()));
    if ((d.sow.deliveryNote || '').trim()) timing.push(d.sow.deliveryNote.trim());
    setText($('svTiming'), timing.join(' · '), '');
  }

  /* ---------------- sheet chrome ---------------- */

  function applyPaper() {
    var rule = $('pageRule');
    if (rule) {
      rule.textContent = state.paper === 'letter'
        ? '@media print{@page{size:letter;margin:12mm}}'
        : '@media print{@page{size:A4;margin:12mm}}';
    }
    var sheets = document.querySelectorAll('.sheet');
    for (var i = 0; i < sheets.length; i++) {
      sheets[i].style.width = state.paper === 'letter' ? '816px' : '794px';
    }
  }

  function activeSheet() {
    return state.doc === 'sow' ? $('sheetSow') : $('sheetQuote');
  }

  function fitPreview() {
    var scaler = $('sheetScaler');
    var sheet = activeSheet();
    if (!scaler || !sheet) return;
    var baseW = state.paper === 'letter' ? 816 : 794;
    var avail = scaler.clientWidth || 0;
    if (!avail) return;
    var scale = Math.min(1, avail / baseW);
    sheet.style.transform = 'scale(' + scale + ')';
    scaler.style.height = Math.ceil((sheet.offsetHeight || 1040) * scale) + 'px';
  }

  var fitTimer = null;
  function queueFit() {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitPreview, 60);
  }

  function render() {
    var sheetQ = $('sheetQuote');
    var sheetS = $('sheetSow');
    if (sheetQ) sheetQ.className = 'sheet tpl-' + (state.template || 'studio') + ' paper-' + (state.paper || 'a4');
    if (sheetS) sheetS.className = 'sheet sheet--sow tpl-' + (state.template || 'studio') + ' paper-' + (state.paper || 'a4');
    renderQuote();
    renderSow();
    applyPaper();
    setValidNote();
    syncMilestoneAmounts();
    queueFit();
  }

  function setValidNote() {
    var note = $('validNote');
    if (!note) return;
    var v = validUntil();
    note.textContent = v
      ? 'Valid until ' + C.prettyDate(v) + ' · ' + plural(C.num(state.quote.validDays), 'day') + ' from the issue date'
      : 'Set an issue date to see the expiry';
  }

  /* ---------------- plain-text export ---------------- */

  function quoteText() {
    var d = state;
    var t = totals();
    var s = schedule();
    var out = [];
    out.push('QUOTE ' + (d.quote.number || ''));
    out.push('Issued ' + (C.prettyDate(d.quote.issue) || '—') + '  ·  Valid until ' + (C.prettyDate(validUntil()) || '—'));
    out.push('');
    if (d.biz.name) out.push('From: ' + d.biz.name + (d.biz.email ? ' <' + d.biz.email + '>' : '') + (d.biz.address ? ', ' + d.biz.address : ''));
    if (d.project.client) out.push('To: ' + d.project.client + (d.project.clientEmail ? ' <' + d.project.clientEmail + '>' : ''));
    out.push('');
    if (d.project.title) out.push(d.project.title);
    d.quote.items.forEach(function (item, i) {
      var desc = (item.desc || '').trim() || 'Item ' + (i + 1);
      out.push('- ' + desc + ' | ' + C.formatNumber(C.num(item.qty), 2) + ' × ' + money(C.num(item.rate)) + ' = ' + money(t.lineAmounts[i]));
      if ((item.detail || '').trim()) out.push('    ' + item.detail.trim());
    });
    out.push('');
    out.push('Subtotal: ' + money(t.subtotal));
    if (t.discount > 0) out.push('Discount: −' + money(t.discount));
    out.push((taxLabel() || 'Tax') + ' ' + C.num(d.quote.taxRate) + '%: ' + money(t.tax));
    out.push('Project total: ' + money(t.total));
    if (s.rows.length && d.quote.showSchedule) {
      out.push('');
      out.push('Payment schedule');
      s.rows.forEach(function (r) {
        out.push('- ' + (r.name || 'Milestone') + (r.trigger ? ' (' + r.trigger + ')' : '') + ': ' + C.formatNumber(r.percent, 2) + ' % = ' + money(r.amount));
      });
      if (!s.balanced) out.push('! Milestones add up to ' + C.formatNumber(s.percentTotal, 2) + ' %, not 100 %');
    }
    if ((d.quote.notes || '').trim()) {
      out.push('');
      out.push('Notes: ' + d.quote.notes.trim());
    }
    out.push('');
    out.push('Scope: see ' + (d.sow.number || 'the statement of work') + '.');
    return out.join('\n');
  }

  function sowText() {
    var d = state;
    var t = totals();
    var s = schedule();
    var out = [];
    out.push('STATEMENT OF WORK ' + (d.sow.number || ''));
    out.push((d.project.title || 'Project') + '  ·  Quote ref. ' + (d.quote.number || '—') + '  ·  Issued ' + (C.prettyDate(d.quote.issue) || '—'));
    out.push('');
    out.push('Client: ' + (d.project.client || '—') + (d.project.clientEmail ? ' <' + d.project.clientEmail + '>' : ''));
    out.push('Service provider: ' + (d.biz.name || '—') + (d.biz.email ? ' <' + d.biz.email + '>' : ''));
    var n = 0;
    var sec = function (title, body) { n += 1; out.push(''); out.push(n + '. ' + title); out.push(body); };
    var secList = function (title, items, empty) {
      n += 1;
      out.push('');
      out.push(n + '. ' + title);
      if (!items.length) out.push('- ' + empty);
      else items.forEach(function (i) { out.push('- ' + i); });
    };

    sec('Objective', (d.sow.objective || '—').trim());
    secList('Scope of work', lines(d.sow.deliverables), '(not specified)');
    secList('Not included', lines(d.sow.exclusions), '(not specified)');
    secList('Client responsibilities', lines(d.sow.responsibilities), '(not specified)');
    sec('Revisions & acceptance', revisionsText());

    n += 1;
    out.push('');
    out.push(n + '. Timeline & milestones');
    s.rows.forEach(function (r) {
      out.push('- ' + (r.name || 'Milestone') + (r.trigger ? ' — ' + r.trigger : '') + ' — ' + C.formatNumber(r.percent, 2) + ' % — ' + money(r.amount));
    });
    out.push('Project total: ' + money(t.total));
    if (d.sow.start) out.push('Start ' + C.prettyDate(d.sow.start) + (C.num(d.sow.weeks) ? ', ' + plural(C.num(d.sow.weeks), 'week') + ', target ' + C.prettyDate(endDate()) : ''));

    sec('Fees & payment', 'Project total ' + money(t.total) + '. Invoices are payable ' + paymentTermsLabel() + ' from the invoice date. ' + feeNote());
    sec('Intellectual property', d.sow.ipTerms || IP_DEFAULT);
    if (d.sow.keepConfidential) {
      sec('Confidentiality', 'Each party keeps the other\'s non-public information confidential and uses it only to perform this agreement.');
    }
    sec('Changes & termination', changesText());
    if ((d.sow.law || '').trim()) sec('Governing law', 'This agreement is governed by the law of ' + d.sow.law.trim() + '.');
    if ((d.sow.notes || '').trim()) sec('Additional terms', d.sow.notes.trim());
    out.push('');
    out.push('Signed for the client: ______________________  Date ________');
    out.push('Signed for the provider: ____________________  Date ________');
    return out.join('\n');
  }

  /* ---------------- boot ---------------- */

  function init() {
    if (!$('projectForm')) return;
    state = load() || defaultState();
    hydrateForm();
    renderItems();
    renderMilestones();
    applyPaper();
    applyDoc();
    bindForm();
    render();
    setSaveState('');
    window.addEventListener('resize', queueFit);
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(queueFit).catch(function () {});
    }
    window.addEventListener('beforeprint', fitPreview);
    window.addEventListener('afterprint', queueFit);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // exposed for the automated test harness
  window.QCKQuote = {
    getState: function () { return state; },
    setState: function (s) { state = s; },
    totals: totals,
    schedule: schedule,
    quoteText: quoteText,
    sowText: sowText
  };
})();
