/*!
 * shift-app.js — DOM wiring for Shift Pay.
 *
 * The arithmetic lives in shift-core.js; this file only reads the form, keeps a
 * draft in the visitor's own browser, and paints the result. Every input
 * recomputes, because there is nothing to submit and no reason to make someone
 * press a button to see their own pay.
 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var FIELDS = {
    hourlyRate: 'hourlyRate', monthlySalary: 'monthlySalary', monthlyHours: 'monthlyHours',
    daysPerWeek: 'daysPerWeek', regularHours: 'regularHours', overtimeHours: 'overtimeHours',
    nightHours: 'nightHours', holidayHours: 'holidayHours', paidBreakMinutes: 'paidBreakMinutes',
    otMultiplier: 'otMultiplier', nightPremium: 'nightPremium', holidayMultiplier: 'holidayMultiplier',
    socialRate: 'socialRate', taxRate: 'taxRate', otherRate: 'otherRate'
  };

  var state = null;
  var result = null;
  var lastWritten = null;

  function money(n) { return SHIFT.money(n, state.currency); }

  function readForm() {
    var next = {
      preset: state.preset,
      currency: $('#currency').value,
      basis: $('#basisToggle .is-active').getAttribute('data-basis'),
      weeklyHoliday: $('#weeklyHoliday').checked,
      weeklyCap: state.weeklyCap,
      nightFrom: state.nightFrom,
      nightTo: state.nightTo
    };
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      next[id] = el ? el.value : 0;
    });
    return next;
  }

  function writeForm(values) {
    $('#currency').value = values.currency;
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = values[id];
    });
    $('#weeklyHoliday').checked = !!values.weeklyHoliday;
    setBasis(values.basis, true);
    paintPresetNote(values.preset);
    markPresetChips(values.preset);
    lastWritten = JSON.stringify(inputSnapshot());
  }

  function inputSnapshot() {
    var snap = { currency: $('#currency').value, basis: $('#basisToggle .is-active').getAttribute('data-basis') };
    Object.keys(FIELDS).forEach(function (id) { snap[id] = document.getElementById(id).value; });
    snap.weeklyHoliday = $('#weeklyHoliday').checked;
    snap.preset = state.preset;
    return snap;
  }

  function setBasis(basis, silent) {
    $$('#basisToggle .seg-btn').forEach(function (b) {
      var on = b.getAttribute('data-basis') === basis;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('#salaryFields').hidden = basis !== 'salary';
    $('#hourlyField').hidden = basis === 'salary';
    if (!silent) render();
  }

  function markPresetChips(key) {
    $$('#presetChips .chip').forEach(function (c) {
      c.setAttribute('aria-pressed', c.getAttribute('data-preset') === key ? 'true' : 'false');
    });
  }

  function paintPresetNote(key) {
    var preset = SHIFT.PRESETS[key];
    var note = $('#presetNote');
    if (preset) { note.textContent = preset.note; return; }
    note.textContent = 'Your own numbers. Nothing here is sent anywhere.';
  }

  function applyPreset(key) {
    var preset = SHIFT.PRESETS[key];
    if (!preset) return;
    state.preset = key;
    state.weeklyCap = preset.values.weeklyCap;
    state.nightFrom = preset.values.nightFrom;
    state.nightTo = preset.values.nightTo;
    var values = {};
    Object.keys(preset.values).forEach(function (k) { values[k] = preset.values[k]; });
    values.preset = key;
    writeForm(values);
    render();
    toast('Loaded the ' + preset.label.replace(' \u00b7 ', ' · ') + ' preset');
  }

  /* ------------------------------------------------------------------ render */

  function render() {
    var input = readForm();
    result = SHIFT.compute(input);
    state.currency = result.currency;
    state.preset = input.preset;

    $('#payslipCurrency').textContent = result.currency;
    $('#netValue').textContent = money(result.netMonthly);
    $('#netSub').textContent = money(result.grossMonthly) + ' gross \u2212 ' +
      money(result.deductions.total) + ' deductions (' + SHIFT.pct(result.deductions.rate) + ')';

    $('#figDaily').innerHTML = money(result.grossDaily) + '<small>gross, one shift</small>';
    $('#figWeekly').innerHTML = money(result.grossWeekly) + '<small>gross for the week above</small>';
    $('#figYearly').innerHTML = money(result.grossYearly) + '<small>gross, 52 weeks</small>';
    $('#figAllIn').innerHTML = money(result.allInHourly) + '<small>per hour actually worked</small>';

    paintSplit(result);
    paintTable(result);
    paintWarnings(result);
    paintAssumptions(result);
    paintHourlyHint(result);

    $('#weekHours').textContent = SHIFT.round(result.input.regularHours + result.input.overtimeHours + result.input.holidayHours, 2) + ' h';
    $('#deductionCount').textContent = SHIFT.pct(result.deductions.rate);

    $('#printBtn').disabled = result.grossMonthly <= 0;
    $('#copyBtn').disabled = result.grossMonthly <= 0;

    saveDraft();
  }

  function paintHourlyHint(r) {
    var hint = $('#rateHint');
    if (!hint) return;
    if (r.input.basis === 'salary') {
      hint.textContent = 'Monthly pay \u00f7 ' + SHIFT.round(r.input.monthlyHours, 2) +
        ' h = ' + SHIFT.money(r.rate, r.currency) + ' an hour. Change the hours to match your contract.';
    } else {
      hint.textContent = 'The rate on your contract, before any premium. Overtime and holiday multipliers are applied to this number.';
    }
  }

  function paintSplit(r) {
    var bar = $('#splitBar');
    var legend = $('#splitLegend');
    bar.innerHTML = '';
    legend.innerHTML = '';
    r.components.forEach(function (c) {
      if (c.weekly <= 0) return;
      var seg = document.createElement('i');
      seg.style.width = c.share + '%';
      seg.style.background = c.color;
      seg.setAttribute('title', c.label + ': ' + SHIFT.pct(c.share));
      bar.appendChild(seg);

      var item = document.createElement('span');
      var dot = document.createElement('b');
      dot.style.background = c.color;
      item.appendChild(dot);
      item.appendChild(document.createTextNode(c.label + ' ' + SHIFT.pct(c.share)));
      legend.appendChild(item);
    });
    if (!bar.children.length) {
      var empty = document.createElement('i');
      empty.style.width = '100%';
      empty.style.background = '#e4e0d6';
      bar.appendChild(empty);
    }
    $('#splitTotal').textContent = r.grossWeekly > 0 ? money(r.grossWeekly) + ' a week' : 'no hours yet';
  }

  function paintTable(r) {
    var body = $('#payTableBody');
    body.innerHTML = '';
    r.components.forEach(function (c) {
      var tr = document.createElement('tr');
      if (c.weekly <= 0) tr.className = 'is-off';
      var th = document.createElement('td');
      var sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = c.color;
      th.appendChild(sw);
      th.appendChild(document.createTextNode(c.label));
      var hours = document.createElement('td');
      hours.textContent = c.hours > 0 ? SHIFT.round(c.hours, 2) + ' h' : '\u2014';
      var week = document.createElement('td');
      week.textContent = c.weekly > 0 ? SHIFT.money(c.weekly, r.currency) : '\u2014';
      var month = document.createElement('td');
      month.textContent = c.weekly > 0 ? SHIFT.money(c.monthly, r.currency) : '\u2014';
      var share = document.createElement('td');
      share.className = 'share';
      if (c.weekly > 0) {
        share.textContent = SHIFT.pct(c.share);
        var bar = document.createElement('span');
        bar.className = 'rowbar';
        var fill = document.createElement('i');
        fill.style.width = Math.max(2, c.share) + '%';
        fill.style.background = c.color;
        bar.appendChild(fill);
        share.appendChild(bar);
      } else {
        share.textContent = '\u2014';
      }
      [th, hours, week, month, share].forEach(function (td) { tr.appendChild(td); });
      body.appendChild(tr);
    });

    var total = document.createElement('tr');
    total.className = 'total';
    total.innerHTML = '<td>Gross</td><td>' + SHIFT.round(r.hoursWorked, 2) + ' h</td><td>' +
      SHIFT.money(r.grossWeekly, r.currency) + '</td><td>' + SHIFT.money(r.grossMonthly, r.currency) + '</td><td>100%</td>';
    body.appendChild(total);
  }

  function paintWarnings(r) {
    var list = $('#warnList');
    list.innerHTML = '';
    if (!r.warnings.length) { list.hidden = true; return; }
    list.hidden = false;
    r.warnings.forEach(function (w) {
      var li = document.createElement('li');
      if (w.level === 'info') li.className = 'is-info';
      li.textContent = w.text;
      list.appendChild(li);
    });
  }

  /* The printed page keeps no form, so the assumptions are printed with it —
   * a payslip with no stated hourly rate is not evidence of anything. */
  function paintAssumptions(r) {
    var box = $('#printAssumptions');
    if (!box) return;
    var i = r.input;
    var rows = [
      ['Preset', (SHIFT.PRESETS[i.preset] || { label: 'Custom' }).label.replace(' \u00b7 ', ' / ')],
      ['Hourly rate', SHIFT.money(r.rate, r.currency) + (i.basis === 'salary' ? ' (from ' + SHIFT.money(i.monthlySalary, r.currency) + ' over ' + SHIFT.round(i.monthlyHours, 2) + ' h)' : '')],
      ['Week', SHIFT.round(i.regularHours, 2) + ' h regular + ' + SHIFT.round(i.overtimeHours, 2) + ' h overtime + ' +
        SHIFT.round(i.holidayHours, 2) + ' h holiday, ' + SHIFT.round(i.daysPerWeek, 0) + ' days'],
      ['Night', SHIFT.round(i.nightHours, 2) + ' h at +' + SHIFT.round(i.nightPremium, 2) + 'x (' + i.nightFrom + ':00-' + pad(i.nightTo) + ':00)'],
      ['Multipliers', 'overtime ' + SHIFT.round(i.otMultiplier, 2) + 'x, holiday ' + SHIFT.round(i.holidayMultiplier, 2) + 'x' +
        (i.weeklyHoliday ? ', weekly holiday allowance on' : '')],
      ['Deductions', SHIFT.round(r.deductions.rate, 2) + '% of gross (' + SHIFT.money(r.deductions.total, r.currency) + ' a month)']
    ];
    box.innerHTML = '';
    rows.forEach(function (pair) {
      var dt = document.createElement('dt');
      dt.textContent = pair[0];
      var dd = document.createElement('dd');
      dd.textContent = pair[1];
      box.appendChild(dt);
      box.appendChild(dd);
    });
  }

  function pad(n) { return String(Math.round(n)).padStart(2, '0'); }

  /* ------------------------------------------------------------------ drafts */

  function saveDraft() {
    var snap = inputSnapshot();
    var json = JSON.stringify(snap);
    if (json === lastWritten) return;
    lastWritten = json;
    try { window.localStorage.setItem('shiftpay.draft.v1', json); } catch (e) { /* private mode */ }
  }

  function loadDraft() {
    try {
      var raw = window.localStorage.getItem('shiftpay.draft.v1');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function clearDraft() {
    try { window.localStorage.removeItem('shiftpay.draft.v1'); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ actions */

  var toastEl = null;
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  function copySummary() {
    if (!result) return;
    var text = SHIFT.toText(result);
    var done = function () { toast('Copied. Paste it into a message or a document.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('Copy failed — select the text and copy it by hand.'); }
    document.body.removeChild(area);
  }

  /* ------------------------------------------------------------------- setup */

  function bindForm() {
    $$('#presetChips .chip').forEach(function (chip) {
      chip.addEventListener('click', function () { applyPreset(chip.getAttribute('data-preset')); });
    });

    $$('#basisToggle .seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { setBasis(btn.getAttribute('data-basis')); });
    });

    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    $('#weeklyHoliday').addEventListener('change', render);
    $('#currency').addEventListener('change', render);

    $('#printBtn').addEventListener('click', function () { window.print(); });
    $('#copyBtn').addEventListener('click', copySummary);

    $('#resetBtn').addEventListener('click', function () {
      clearDraft();
      applyPreset(state.preset);
      toast('Reset to the preset.');
    });

    document.addEventListener('keydown', function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'p') {
        if (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
        ev.preventDefault();
        window.print();
      }
    });
  }

  function boot() {
    var preset = SHIFT.PRESETS.global;
    state = {
      preset: 'global',
      currency: preset.values.currency,
      weeklyCap: preset.values.weeklyCap,
      nightFrom: preset.values.nightFrom,
      nightTo: preset.values.nightTo
    };
    var values = {};
    Object.keys(SHIFT.DEFAULTS).forEach(function (k) { values[k] = SHIFT.DEFAULTS[k]; });
    writeForm(values);

    var draft = loadDraft();
    if (draft && draft.currency) {
      state.weeklyCap = SHIFT.PRESETS[draft.preset] ? SHIFT.PRESETS[draft.preset].values.weeklyCap : 0;
      state.nightFrom = SHIFT.PRESETS[draft.preset] ? SHIFT.PRESETS[draft.preset].values.nightFrom : 22;
      state.nightTo = SHIFT.PRESETS[draft.preset] ? SHIFT.PRESETS[draft.preset].values.nightTo : 6;
      writeForm(draft);
    }

    bindForm();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.SHIFT_APP = { render: render, applyPreset: applyPreset, getResult: function () { return result; } };
})();
