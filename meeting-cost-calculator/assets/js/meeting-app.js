/*!
 * meeting-app.js — DOM wiring for Meeting Meter.
 *
 * The arithmetic lives in meeting-core.js; this file keeps the clock, reads the
 * form, rebuilds the agenda editor, and paints the meter, the agenda table and
 * the minutes. The clock runs from wall-clock time (Date.now), so a backgrounded
 * or throttled tab still shows the right elapsed time when it comes back.
 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var DRAFT_KEY = 'meetingmeter.draft.v1';
  var TICK_MS = 250;

  var NUMBER_FIELDS = ['attendees', 'rate', 'overhead', 'plannedMinutes'];

  var state = {
    preset: MEETING.DEFAULTS.preset,
    currency: MEETING.DEFAULTS.currency,
    agenda: MEETING.DEFAULT_AGENDA.map(cloneItem),
    elapsed: 0,
    marks: [],
    running: false,
    anchor: 0,          /* wall-clock ms that corresponds to elapsed = 0 */
    timer: null,
    lastWritten: null
  };

  var result = null;

  function cloneItem(item) {
    return { id: item.id, title: item.title, minutes: item.minutes };
  }

  /* --------------------------------------------------------------- the clock */

  function startClock() {
    if (state.running) return;
    state.running = true;
    state.anchor = Date.now() - state.elapsed * 1000;
    state.timer = window.setInterval(tick, TICK_MS);
    render();
  }

  function pauseClock() {
    if (!state.running) return;
    state.elapsed = elapsedNow();
    state.running = false;
    if (state.timer) { window.clearInterval(state.timer); state.timer = null; }
    render();
  }

  function toggleClock() {
    if (state.running) pauseClock(); else startClock();
  }

  function resetClock() {
    if (state.timer) { window.clearInterval(state.timer); state.timer = null; }
    state.running = false;
    state.elapsed = 0;
    state.marks = [];
    render();
    toast('Clock reset. The room and the agenda were kept.');
  }

  function elapsedNow() {
    if (!state.running) return state.elapsed;
    return Math.min(MEETING.MAX_SECONDS, Math.max(0, (Date.now() - state.anchor) / 1000));
  }

  function tick() { render(); }

  function closeItem() {
    if (state.marks.length >= state.agenda.length) { toast('Every agenda item is already closed.'); return; }
    var at = elapsedNow();
    if (!state.running) state.elapsed = at;
    if (at <= 0) { toast('Start the clock first — an item closed at 0:00 records nothing.'); return; }
    state.marks.push(at);
    render();
    var row = state.agenda[state.marks.length - 1];
    if (row) toast('Closed “' + (row.title || 'untitled') + '” at ' + MEETING.clock(at) + '.');
  }

  function undoItem() {
    if (!state.marks.length) { toast('Nothing to undo.'); return; }
    state.marks.pop();
    render();
    toast('Reopened the last item.');
  }

  /* ------------------------------------------------------------------ reading */

  function readSetupIntoState() {
    state.currency = $('#currency').value;
    state.preset = state.preset;
  }

  function rawState() {
    var raw = {
      preset: state.preset,
      currency: $('#currency').value,
      title: $('#title').value,
      rate: $('#rate').value,
      overhead: $('#overhead').value,
      attendees: $('#attendees').value,
      plannedMinutes: $('#plannedMinutes').value,
      recurrence: currentRecurrence(),
      agenda: state.agenda,
      elapsed: state.running ? elapsedNow() : state.elapsed,
      marks: state.marks,
      decisions: $('#decisions').value,
      actions: $('#actions').value
    };
    return raw;
  }

  function currentRecurrence() {
    var chip = $('#recChips .chip[aria-pressed="true"]');
    return chip ? chip.getAttribute('data-rec') : MEETING.DEFAULTS.recurrence;
  }

  /* ----------------------------------------------------------------- painting */

  function render() {
    var raw = rawState();
    result = MEETING.compute(raw);
    state.currency = result.currency;
    state.elapsed = result.elapsed;
    paintMeter(result);
    paintNow(result);
    paintRail(result);
    paintTable(result);
    paintWarnings(result);
    paintAgendaSummary(result);
    paintEditorCosts();
    paintPrint(result);
    saveDraft();
  }

  function money(n) { return MEETING.money(n, result.currency); }

  function paintMeter(r) {
    $('#meterCost').textContent = money(r.cost);
    $('#meterBasis').textContent = r.elapsed > 0
      ? money(r.burnMinute) + ' a minute \u00d7 ' +
        (r.elapsed < 60 ? MEETING.clock(r.elapsed) : MEETING.duration(r.elapsed)) + ' elapsed'
      : 'nothing counted yet \u00b7 ' + money(r.plannedTotal) + ' booked';

    var badge = $('#meterState');
    var label = 'Ready';
    var cls = '';
    if (r.elapsed > r.plannedSeconds) { label = 'Over'; cls = 'is-over'; }
    else if (state.running) { label = 'Running'; cls = 'is-running'; }
    else if (r.elapsed > 0) { label = 'Paused'; cls = 'is-paused'; }
    badge.textContent = label;
    badge.className = 'meter-badge' + (cls ? ' ' + cls : '');

    $('#meterClock').textContent = MEETING.clock(r.elapsed);
    $('#meterOf').textContent = 'of ' + Math.round(r.plannedSeconds / 60) + ' min booked' +
      (r.overrunSeconds > 0 ? ' \u00b7 ' + MEETING.duration(r.overrunSeconds) + ' over' : '');
    $('#railScaleEnd').textContent = Math.round(Math.max(r.plannedSeconds, r.agenda.plannedSeconds, r.elapsed) / 60) + ':00';

    $('#burnRate').textContent = money(r.burnMinute) + ' /min';
    $('#plannedTotal').textContent = money(r.plannedTotal);
    $('#plannedLabel').textContent = r.overrunSeconds > 0 ? 'The booking was' : 'If it ends on time';
    $('#personHours').textContent = MEETING.round(r.personHours, 2) + ' h';

    var over = $('#overrunValue');
    over.textContent = r.overrunSeconds > 0 ? money(r.overrunCost) : 'none';
    over.className = r.overrunSeconds > 0 ? 'is-over' : '';

    var per = r.recurrence.perYear;
    var yearly = $('#yearlyLine');
    if (per <= 1) {
      yearly.innerHTML = 'A one-off meeting. Set how often it repeats to see what the habit costs.';
    } else {
      yearly.innerHTML = '<b>' + money(r.yearlyCost) + ' a year</b> if a meeting like this happens ' +
        r.recurrence.label.toLowerCase() + ' \u2014 ' + Math.round(r.yearlySeconds / 3600) +
        ' hours on the calendar, ' + Math.round(r.yearlyPersonHours) + ' person-hours' +
        (r.yearlyBasis === 'planned' && r.elapsed > 0 ? ' (at the booked length).' : '.');
    }

    $('#roomRate').textContent = money(r.loadedRate) + '/h loaded';

    var startBtn = $('#startBtn');
    startBtn.textContent = state.running ? 'Pause' : (r.elapsed > 0 ? 'Resume' : 'Start');
    $('#nextBtn').disabled = r.agenda.closed >= r.agenda.rows.length;
    $('#undoBtn').disabled = r.agenda.closed === 0;
  }

  function paintNow(r) {
    var row = r.agenda.activeRow;
    var title = $('#nowTitle');
    var left = $('#nowLeft');
    var st = $('#nowState');
    var lag = $('#lagValue');

    if (!row) {
      title.textContent = 'Add an agenda item';
      left.textContent = 'The meter needs time boxes to run against.';
      st.textContent = 'no agenda';
      lag.textContent = 'On plan';
      lag.className = 'now-lag';
      return;
    }

    title.textContent = (row.title || 'Untitled item');
    if (r.elapsed === 0) {
      st.textContent = 'item 1 of ' + r.agenda.rows.length + ' \u00b7 ' + MEETING.duration(row.seconds) + ' box';
      left.textContent = 'Press Start when the meeting begins.';
      left.className = 'now-left';
    } else if (r.agenda.closed >= r.agenda.rows.length) {
      st.textContent = 'all ' + r.agenda.rows.length + ' items closed';
      left.textContent = 'Everything on the agenda has been closed. The clock can keep running if the meeting does.';
      left.className = 'now-left';
    } else {
      st.textContent = 'item ' + r.agenda.activeNumber + ' of ' + r.agenda.rows.length;
      if (r.agenda.inItemLeftSeconds >= 0) {
        left.textContent = MEETING.duration(r.agenda.inItemLeftSeconds) + ' left in this time box';
        left.className = 'now-left';
      } else {
        left.textContent = MEETING.duration(-r.agenda.inItemLeftSeconds) + ' past this time box';
        left.className = 'now-left is-over';
      }
    }

    if (r.agenda.lagSeconds > 30) {
      lag.textContent = MEETING.duration(r.agenda.lagSeconds) + ' behind the agenda as written';
      lag.className = 'now-lag is-late';
    } else if (r.agenda.lagSeconds < -30) {
      lag.textContent = MEETING.duration(-r.agenda.lagSeconds) + ' ahead of the agenda as written';
      lag.className = 'now-lag';
    } else if (r.agenda.closed > 0) {
      lag.textContent = 'On plan \u2014 ' + r.agenda.closed + ' item' + (r.agenda.closed === 1 ? '' : 's') + ' closed';
      lag.className = 'now-lag';
    } else {
      lag.textContent = 'On plan';
      lag.className = 'now-lag';
    }
  }

  function paintRail(r) {
    var rail = $('#rail');
    rail.innerHTML = '';
    /* The rail is the agenda as written: its boxes keep their length, the white
       line is the clock, and the dashed marker is where the booking ends — so a
       clock past that marker is the overrun, drawn. */
    var scale = Math.max(r.plannedSeconds, r.agenda.plannedSeconds, r.elapsed, 60);

    r.agenda.rows.forEach(function (row) {
      if (row.seconds <= 0) return;
      var seg = document.createElement('i');
      seg.className = 'rail-seg';
      seg.style.left = (row.startSec / scale) * 100 + '%';
      seg.style.width = Math.max(0.35, (row.seconds / scale) * 100) + '%';
      seg.style.background = row.railColor;
      if (row.status === 'done') seg.classList.add('is-past');
      else if (row.status === 'active' && r.elapsed < row.endSec) seg.classList.add('is-active');
      seg.title = row.title + ' \u2014 ' + MEETING.duration(row.seconds) +
        (row.actualSeconds !== null && row.actualSeconds >= 60 ? ' (ran ' + MEETING.duration(row.actualSeconds) + ')' : '');
      rail.appendChild(seg);
    });

    var now = document.createElement('i');
    now.className = 'rail-now';
    now.style.left = Math.min(100, (r.elapsed / scale) * 100) + '%';
    rail.appendChild(now);

    if (r.overrunSeconds > 0) {
      var over = document.createElement('i');
      over.className = 'rail-over';
      over.style.left = (r.plannedSeconds / scale) * 100 + '%';
      over.style.width = Math.min(100, (r.overrunSeconds / scale) * 100) + '%';
      rail.appendChild(over);
    }

    var end = document.createElement('i');
    end.className = 'rail-end';
    end.style.left = Math.min(100, (r.plannedSeconds / scale) * 100) + '%';
    rail.appendChild(end);
  }

  function paintTable(r) {
    var body = $('#agendaBody');
    body.innerHTML = '';
    r.agenda.rows.forEach(function (row, i) {
      var tr = document.createElement('tr');
      if (row.status === 'pending') tr.className = 'is-pending';
      if (row.status === 'active' && r.elapsed > 0) tr.className = 'is-active';

      var name = document.createElement('td');
      var sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = row.color;
      name.appendChild(sw);
      name.appendChild(document.createTextNode(row.title || 'Untitled item'));
      if (row.status === 'done' && row.actualSeconds !== null && Math.abs(row.deltaSeconds) > 30) {
        var d = document.createElement('span');
        d.className = 'delta';
        d.textContent = (row.deltaSeconds > 0 ? '+' : '\u2212') + MEETING.duration(Math.abs(row.deltaSeconds));
        name.appendChild(d);
      }

      var plan = document.createElement('td');
      plan.textContent = MEETING.duration(row.seconds);
      var actual = document.createElement('td');
      actual.textContent = row.actualSeconds === null ? '\u2014' : MEETING.duration(row.actualSeconds);
      var cost = document.createElement('td');
      cost.textContent = row.actualCost === null ? money(row.plannedCost) : money(row.actualCost);
      if (row.actualCost === null) cost.style.color = '#a8a294';

      [name, plan, actual, cost].forEach(function (td) { tr.appendChild(td); });
      body.appendChild(tr);
    });

    var total = document.createElement('tr');
    total.className = 'total';
    total.innerHTML = '<td>Total</td><td>' + MEETING.duration(r.agenda.plannedSeconds) + '</td><td>' +
      MEETING.duration(r.elapsed) + '</td><td>' + money(r.cost) + '</td>';
    body.appendChild(total);

    $('#splitTotal').textContent = money(r.burnMinute) + ' a minute';
    var foot = $('#splitFoot');
    if (r.elapsed === 0) {
      foot.textContent = 'The plan column is the cost each item will carry. Start the clock and press Next item as each box closes to record the real minutes.';
    } else {
      var plannedVs = r.elapsed - r.agenda.plannedSeconds;
      foot.textContent = 'Actual time is attributed from the clock and the marks, so the column adds up to the meeting: ' +
        MEETING.duration(r.elapsed) + ' against a ' + MEETING.duration(r.agenda.plannedSeconds) + ' agenda (' +
        MEETING.signedDuration(plannedVs) + ').';
    }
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

  function paintAgendaSummary(r) {
    $('#agendaTotal').textContent = Math.round(r.agenda.plannedMinutes) + ' min in ' + r.agenda.rows.length + ' item' +
      (r.agenda.rows.length === 1 ? '' : 's');
    var delta = $('#agendaDelta');
    var diff = r.agenda.plannedMinutes - r.input.plannedMinutes;
    if (!r.agenda.plannedMinutes) {
      delta.textContent = 'No time allocated yet';
      delta.className = 'agenda-delta';
    } else if (Math.abs(diff) < 1) {
      delta.textContent = 'Fills the booked ' + Math.round(r.input.plannedMinutes) + ' min exactly';
      delta.className = 'agenda-delta is-ok';
    } else if (diff > 0) {
      delta.textContent = Math.round(diff) + ' min more agenda than the booking';
      delta.className = 'agenda-delta is-over';
    } else {
      delta.textContent = Math.round(-diff) + ' min unallocated';
      delta.className = 'agenda-delta';
    }
    $('#rateHint').textContent = MEETING.money(r.loadedRate, r.currency) +
      ' an hour for the room \u2014 ' + r.input.attendees + ' people at ' +
      MEETING.money(r.input.rate, r.currency) + ' blended, loaded \u00d7' + MEETING.round(r.input.overhead, 2) + '.';
  }

  function paintPrint(r) {
    var d = $('#printDecisions');
    var a = $('#printActions');
    d.innerHTML = '';
    a.innerHTML = '';
    if (!r.decisions.length) { d.innerHTML = '<li>None recorded.</li>'; }
    r.decisions.forEach(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      d.appendChild(li);
    });
    if (!r.actions.length) { a.innerHTML = '<li>None recorded.</li>'; }
    r.actions.forEach(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      a.appendChild(li);
    });
    $('#printFoot').textContent = 'Cost is an estimate from the blended rate and overhead entered (' +
      money(r.loadedRate) + ' an hour for ' + r.input.attendees + ' people), not an accounting figure. ' +
      'Minutes generated in the browser at wlalsrb1109-ctrl.github.io/meeting-cost-calculator on ' +
      new Date().toISOString().slice(0, 10) + '.';
  }

  /* ------------------------------------------------------------ agenda editor */

  function renderAgendaEditor() {
    var list = $('#agendaRows');
    list.innerHTML = '';
    state.agenda.forEach(function (item, i) {
      var li = document.createElement('li');
      li.className = 'agenda-row';
      li.setAttribute('data-id', item.id);

      var num = document.createElement('span');
      num.className = 'agenda-num';
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(i + 1).padStart(2, '0');

      var title = document.createElement('input');
      title.className = 'input agenda-title';
      title.type = 'text';
      title.maxLength = 90;
      title.value = item.title;
      title.placeholder = 'Item name';
      title.setAttribute('aria-label', 'Agenda item ' + (i + 1));
      title.addEventListener('input', function () {
        item.title = title.value;
        render();
      });

      var mins = document.createElement('input');
      mins.className = 'input input-num agenda-min';
      mins.type = 'number';
      mins.inputMode = 'numeric';
      mins.min = '0';
      mins.max = '480';
      mins.step = '1';
      mins.value = item.minutes;
      mins.setAttribute('aria-label', 'Minutes for item ' + (i + 1));
      mins.addEventListener('input', function () {
        item.minutes = mins.value === '' ? 0 : mins.value;
        render();
        paintEditorCosts();
      });

      var cost = document.createElement('span');
      cost.className = 'agenda-cost';
      cost.textContent = '\u2014';

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'agenda-del';
      del.setAttribute('aria-label', 'Remove item ' + (i + 1));
      del.title = 'Remove';
      del.textContent = '\u00d7';
      del.addEventListener('click', function () { removeItem(i); });

      li.appendChild(num);
      li.appendChild(title);
      li.appendChild(mins);
      li.appendChild(cost);
      li.appendChild(del);
      list.appendChild(li);
    });
    paintEditorCosts();
  }

  function paintEditorCosts() {
    if (!result) return;
    $$('#agendaRows .agenda-row').forEach(function (li, i) {
      var cell = $('.agenda-cost', li);
      var row = result.agenda.rows[i];
      if (cell && row) cell.textContent = MEETING.money(row.plannedCost, result.currency);
      var num = $('.agenda-num', li);
      if (num) num.textContent = String(i + 1).padStart(2, '0');
    });
  }

  function addItem() {
    if (state.agenda.length >= 12) { toast('Twelve items is the limit — beyond that it is not an agenda.'); return; }
    state.agenda.push({ id: 'a' + Date.now().toString(36), title: '', minutes: 10 });
    renderAgendaEditor();
    render();
    var inputs = $$('#agendaRows .agenda-title');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }

  function removeItem(index) {
    if (state.agenda.length <= 1) { toast('Keep at least one item — the meter needs a time box.'); return; }
    state.agenda.splice(index, 1);
    state.marks = state.marks.slice(0, Math.min(state.marks.length, state.agenda.length));
    renderAgendaEditor();
    render();
  }

  /* ------------------------------------------------------------------- presets */

  function applyPreset(key) {
    var preset = MEETING.PRESETS[key];
    if (!preset) return;
    state.preset = key;
    state.agenda = preset.agenda.map(function (item, i) {
      return { id: 'a' + (i + 1), title: item.title, minutes: item.minutes };
    });
    state.marks = [];
    state.elapsed = 0;
    if (state.timer) { window.clearInterval(state.timer); state.timer = null; }
    state.running = false;

    $('#attendees').value = preset.values.attendees;
    $('#rate').value = preset.values.rate;
    $('#overhead').value = preset.values.overhead;
    $('#plannedMinutes').value = preset.values.plannedMinutes;
    markChips('#recChips .chip', 'data-rec', preset.values.recurrence);
    $('#presetNote').textContent = preset.note;
    markChips('#presetChips .chip', 'data-preset', key);
    $('#title').value = preset.label === 'Daily standup' ? 'Daily standup'
      : preset.label === 'Client call' ? 'Client call'
      : preset.label === 'Workshop' ? 'Workshop' : 'Weekly team review';

    renderAgendaEditor();
    render();
    toast('Loaded the ' + preset.label + ' example.');
  }

  function markChips(selector, attr, value) {
    $$(selector).forEach(function (chip) {
      chip.setAttribute('aria-pressed', chip.getAttribute(attr) === value ? 'true' : 'false');
    });
  }

  /* -------------------------------------------------------------------- drafts */

  function saveDraft() {
    var snap = {
      preset: state.preset,
      title: $('#title').value,
      currency: $('#currency').value,
      attendees: $('#attendees').value,
      rate: $('#rate').value,
      overhead: $('#overhead').value,
      plannedMinutes: $('#plannedMinutes').value,
      recurrence: currentRecurrence(),
      agenda: state.agenda.map(cloneItem),
      decisions: $('#decisions').value,
      actions: $('#actions').value
    };
    var json = JSON.stringify(snap);
    if (json === state.lastWritten) return;
    state.lastWritten = json;
    try { window.localStorage.setItem(DRAFT_KEY, json); } catch (e) { /* private mode */ }
  }

  function loadDraft() {
    try {
      var raw = window.localStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function clearDraft() {
    try { window.localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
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
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
    var ann = $('#announcer');
    if (ann) ann.textContent = msg;
  }

  function minutesText() {
    if (!result) return '';
    return MEETING.toText(result, { date: new Date().toISOString().slice(0, 10) });
  }

  function copyMinutes() {
    var text = minutesText();
    var done = function () { toast('Minutes copied. Paste them into a document or a message.'); };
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

  function downloadMinutes() {
    var text = minutesText();
    var blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var slug = ($('#title').value || 'meeting').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'meeting';
    a.href = url;
    a.download = slug + '-minutes-' + new Date().toISOString().slice(0, 10) + '.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast('Downloaded ' + a.download);
  }

  /* -------------------------------------------------------------------- setup */

  function bind() {
    $$('#presetChips .chip').forEach(function (chip) {
      chip.addEventListener('click', function () { applyPreset(chip.getAttribute('data-preset')); });
    });

    $$('#recChips .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        markChips('#recChips .chip', 'data-rec', chip.getAttribute('data-rec'));
        render();
      });
    });

    NUMBER_FIELDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    ['title', 'currency', 'decisions', 'actions'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });

    $('#addItemBtn').addEventListener('click', addItem);
    $('#startBtn').addEventListener('click', toggleClock);
    $('#nextBtn').addEventListener('click', closeItem);
    $('#undoBtn').addEventListener('click', undoItem);
    $('#resetTimerBtn').addEventListener('click', resetClock);
    $('#printBtn').addEventListener('click', function () { window.print(); });
    $('#copyBtn').addEventListener('click', copyMinutes);
    $('#downloadBtn').addEventListener('click', downloadMinutes);

    document.addEventListener('keydown', function (ev) {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      /* A focused button already answers Space with a click; handling it here
         as well would toggle the clock twice. */
      if (/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(tag)) return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.code === 'Space' || ev.key === ' ') {
        ev.preventDefault();
        toggleClock();
      } else if (ev.key === 'n' || ev.key === 'N') {
        ev.preventDefault();
        closeItem();
      } else if (ev.key === 'u' || ev.key === 'U') {
        ev.preventDefault();
        undoItem();
      }
    });

    window.addEventListener('beforeunload', function () { if (state.timer) window.clearInterval(state.timer); });
  }

  function boot() {
    var draft = loadDraft();
    if (draft && Array.isArray(draft.agenda) && draft.agenda.length) {
      state.preset = MEETING.PRESETS[draft.preset] ? draft.preset : state.preset;
      state.agenda = draft.agenda.slice(0, 12).map(function (item, i) {
        return { id: item.id || 'a' + (i + 1), title: String(item.title || ''), minutes: item.minutes };
      });
      if (draft.title !== undefined) $('#title').value = draft.title;
      if (draft.currency) $('#currency').value = draft.currency;
      $('#attendees').value = draft.attendees;
      $('#rate').value = draft.rate;
      $('#overhead').value = draft.overhead;
      $('#plannedMinutes').value = draft.plannedMinutes;
      if (draft.decisions !== undefined) $('#decisions').value = draft.decisions;
      if (draft.actions !== undefined) $('#actions').value = draft.actions;
      markChips('#recChips .chip', 'data-rec', draft.recurrence || MEETING.DEFAULTS.recurrence);
      markChips('#presetChips .chip', 'data-preset', state.preset);
      $('#presetNote').textContent = MEETING.PRESETS[state.preset]
        ? MEETING.PRESETS[state.preset].note
        : 'Your own numbers. Nothing here is sent anywhere.';
    } else {
      $('#presetNote').textContent = MEETING.PRESETS[state.preset].note;
    }

    renderAgendaEditor();
    bind();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* A deliberate seam for the browser tests: the clock can be moved without
     waiting, and the state can be read back. Nothing on the page calls it. */
  window.MEETING_APP = {
    render: render,
    applyPreset: applyPreset,
    getResult: function () { return result; },
    getState: function () { return { elapsed: state.elapsed, marks: state.marks.slice(), running: state.running }; },
    isRunning: function () { return state.running; },
    start: startClock,
    pause: pauseClock,
    toggle: toggleClock,
    next: closeItem,
    undo: undoItem,
    resetTimer: resetClock,
    addItem: addItem,
    removeItem: removeItem,
    advance: function (seconds) {
      if (state.running) { state.elapsed = elapsedNow(); state.running = false; if (state.timer) { window.clearInterval(state.timer); state.timer = null; } }
      state.elapsed = Math.min(MEETING.MAX_SECONDS, Math.max(0, state.elapsed + seconds));
      render();
    },
    clearDraft: function () { clearDraft(); state.lastWritten = null; }
  };
})();
