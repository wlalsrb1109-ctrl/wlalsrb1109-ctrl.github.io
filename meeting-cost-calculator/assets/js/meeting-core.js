/*!
 * meeting-core.js — the arithmetic behind Meeting Meter.
 *
 * Pure functions: no DOM, no storage, no network, no clock of its own. The
 * elapsed time and the agenda marks arrive as arguments, so the same state
 * always produces the same numbers and every figure on the page can be tested
 * without waiting for a minute to pass.
 *
 * The model, in one paragraph: a meeting has people, a blended hourly rate and
 * an overhead multiplier, which together give a cost per minute. The meter
 * multiplies that by the seconds elapsed. An agenda is a list of time boxes;
 * each box has a planned cost, and the clock says which box you are in and how
 * much of it is left or overspent. Marks record when each box was actually
 * closed, so the minutes can compare planned against actual, and the whole
 * meeting is priced per occurrence and per year at its recurrence.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MEETING = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_SECONDS = 12 * 3600;
  /* High enough for a won or yen rate — a senior consultant in Korea is easily
     above ₩100,000 an hour, and a cap that silently rewrote that would be a
     wrong number rather than a clamped one. */
  var MAX_RATE = 1000000;
  var MAX_MINUTES = 480;

  var CURRENCIES = [
    { code: 'USD', label: 'US dollar', symbol: '$', decimals: 2 },
    { code: 'EUR', label: 'Euro', symbol: '\u20ac', decimals: 2 },
    { code: 'GBP', label: 'Pound sterling', symbol: '\u00a3', decimals: 2 },
    { code: 'KRW', label: 'Korean won', symbol: '\u20a9', decimals: 0 },
    { code: 'JPY', label: 'Japanese yen', symbol: '\u00a5', decimals: 0 },
    { code: 'AUD', label: 'Australian dollar', symbol: 'A$', decimals: 2 },
    { code: 'CAD', label: 'Canadian dollar', symbol: 'C$', decimals: 2 },
    { code: 'NZD', label: 'New Zealand dollar', symbol: 'NZ$', decimals: 2 },
    { code: 'SGD', label: 'Singapore dollar', symbol: 'S$', decimals: 2 },
    { code: 'HKD', label: 'Hong Kong dollar', symbol: 'HK$', decimals: 2 },
    { code: 'INR', label: 'Indian rupee', symbol: '\u20b9', decimals: 0 },
    { code: 'ZAR', label: 'South African rand', symbol: 'R', decimals: 2 }
  ];

  /* How often the meeting comes back. The yearly figure is the one that makes
     a 30-minute meeting feel like a decision rather than a habit. */
  var RECURRENCE = {
    once: { label: 'One-off', perYear: 1, unit: 'meeting' },
    daily: { label: 'Every working day', perYear: 250, unit: 'working day' },
    weekly: { label: 'Every week', perYear: 52, unit: 'week' },
    biweekly: { label: 'Every two weeks', perYear: 26, unit: 'fortnight' },
    monthly: { label: 'Every month', perYear: 12, unit: 'month' }
  };

  /* Starting points, not recommendations. Each one fills the form so the page
     answers a real question in one click; every field stays editable. */
  var PRESETS = {
    standup: {
      label: 'Daily standup',
      note: 'Five people, 15 minutes. Short and frequent — the kind of meeting whose cost is invisible until it is multiplied by 250 working days.',
      values: { attendees: 5, rate: 40, overhead: 1.3, plannedMinutes: 15, recurrence: 'daily' },
      agenda: [
        { title: 'Blockers', minutes: 8 },
        { title: 'Today\u2019s plan', minutes: 5 },
        { title: 'Parking lot', minutes: 2 }
      ]
    },
    client: {
      label: 'Client call',
      note: 'Three people at consultant rates for 45 minutes. The attendee list is short; the rate is not.',
      values: { attendees: 3, rate: 95, overhead: 1.25, plannedMinutes: 45, recurrence: 'weekly' },
      agenda: [
        { title: 'Context and goal', minutes: 5 },
        { title: 'Scope and options', minutes: 20 },
        { title: 'Price and next steps', minutes: 15 },
        { title: 'Buffer', minutes: 5 }
      ]
    },
    review: {
      label: 'Team review',
      note: 'Eight people for an hour, every week. A 60-minute weekly meeting is 52 hours of eight people\u2019s year.',
      values: { attendees: 8, rate: 62, overhead: 1.35, plannedMinutes: 60, recurrence: 'weekly' },
      agenda: [
        { title: 'Numbers', minutes: 15 },
        { title: 'Blockers', minutes: 15 },
        { title: 'Decisions', minutes: 20 },
        { title: 'Actions and owners', minutes: 10 }
      ]
    },
    workshop: {
      label: 'Workshop',
      note: 'Twelve people for two hours. Long meetings are where the agenda and the timer matter most.',
      values: { attendees: 12, rate: 55, overhead: 1.3, plannedMinutes: 120, recurrence: 'once' },
      agenda: [
        { title: 'Framing', minutes: 10 },
        { title: 'Breakout work', minutes: 45 },
        { title: 'Report back', minutes: 35 },
        { title: 'Decisions', minutes: 20 },
        { title: 'Close', minutes: 10 }
      ]
    }
  };

  var DEFAULTS = {
    preset: 'review',
    currency: 'USD',
    title: 'Weekly team review',
    attendees: 8,
    rate: 62,
    overhead: 1.35,
    plannedMinutes: 60,
    recurrence: 'weekly',
    decisions: '',
    actions: ''
  };

  var DEFAULT_AGENDA = PRESETS.review.agenda.map(function (item, i) {
    return { title: item.title, minutes: item.minutes, id: 'a' + (i + 1) };
  });

  /* Six muted tones for the table swatches: enough to tell the agenda apart,
     quiet enough to print. The rail sits on a dark panel, so it gets its own
     lighter set — ink on ink is an invisible segment. */
  var ITEM_COLORS = ['#111827', '#047857', '#96590f', '#3f5d7d', '#6b7280', '#7c5a8a'];
  var RAIL_COLORS = ['#cbd5e1', '#6ee7b7', '#f2c879', '#9fbfe0', '#b9b4a7', '#d3b3e0'];

  function toNumber(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback;
    var n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : fallback;
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function round(n, digits) {
    var f = Math.pow(10, digits === undefined ? 1 : digits);
    return Math.round(n * f) / f;
  }

  /* Everything that reaches compute() goes through here, so a pasted "abc", a
     negative rate or a four-hour agenda cannot produce NaN or a negative cost. */
  function normalize(raw) {
    var src = raw || {};
    var out = {};

    out.preset = PRESETS[src.preset] ? src.preset : DEFAULTS.preset;
    out.currency = CURRENCIES.some(function (c) { return c.code === src.currency; }) ? src.currency : DEFAULTS.currency;
    out.title = String(src.title === undefined || src.title === null ? DEFAULTS.title : src.title).slice(0, 120);

    out.attendees = Math.round(clamp(toNumber(src.attendees, DEFAULTS.attendees), 1, 500));
    out.rate = clamp(toNumber(src.rate, DEFAULTS.rate), 0, MAX_RATE);
    out.overhead = clamp(toNumber(src.overhead, DEFAULTS.overhead), 1, 3);
    out.plannedMinutes = clamp(toNumber(src.plannedMinutes, DEFAULTS.plannedMinutes), 1, MAX_MINUTES);
    out.recurrence = RECURRENCE[src.recurrence] ? src.recurrence : DEFAULTS.recurrence;

    out.elapsed = clamp(toNumber(src.elapsed, 0), 0, MAX_SECONDS);

    var items = Array.isArray(src.agenda) ? src.agenda : DEFAULT_AGENDA;
    out.agenda = items.slice(0, 12).map(function (item, i) {
      var it = item || {};
      return {
        id: String(it.id || 'a' + (i + 1)),
        title: String(it.title === undefined || it.title === null ? '' : it.title).slice(0, 90),
        minutes: clamp(toNumber(it.minutes, 5), 0, MAX_MINUTES)
      };
    });
    if (!out.agenda.length) out.agenda = [{ id: 'a1', title: '', minutes: 0 }];

    var marks = Array.isArray(src.marks) ? src.marks : [];
    out.marks = marks.slice(0, out.agenda.length).map(function (m) {
      return clamp(toNumber(m, 0), 0, MAX_SECONDS);
    });
    /* A mark cannot be later than the clock, and the marks have to move forward:
       a stray number must not reorder or invert the agenda. */
    out.marks = out.marks.filter(function (m, i) {
      return m <= out.elapsed + 0.001 && (i === 0 || m >= out.marks[i - 1]);
    });

    out.decisions = String(src.decisions || '').slice(0, 4000);
    out.actions = String(src.actions || '').slice(0, 4000);

    return out;
  }

  function loadedRate(input) {
    return input.rate * input.overhead;
  }

  function money(n, currencyCode) {
    var cur = CURRENCIES.filter(function (c) { return c.code === currencyCode; })[0] || CURRENCIES[0];
    var digits = cur.decimals;
    var value = isFinite(n) ? n : 0;
    var rounded = digits === 0 ? Math.round(value) : Math.round(value * 100) / 100;
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency', currency: cur.code,
        minimumFractionDigits: digits, maximumFractionDigits: digits
      }).format(rounded);
    } catch (e) {
      return cur.symbol + rounded.toFixed(digits);
    }
  }

  /* The clock, as a meeting sees it: mm:ss under an hour, h:mm:ss above. */
  function clock(seconds) {
    var s = Math.max(0, Math.round(seconds));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    var mm = String(m).padStart(2, '0');
    if (h > 0) return h + ':' + mm + ':' + String(sec).padStart(2, '0');
    return mm + ':' + String(sec).padStart(2, '0');
  }

  /* A length in words, for a sentence: "1 h 05 min", "45 min". */
  function duration(seconds) {
    var total = Math.max(0, Math.round(seconds / 60));
    var h = Math.floor(total / 60);
    var m = total % 60;
    if (h && m) return h + ' h ' + String(m).padStart(2, '0') + ' min';
    if (h) return h + ' h';
    return m + ' min';
  }

  function signedDuration(seconds) {
    if (!seconds) return 'on plan';
    return (seconds > 0 ? '+' : '\u2212') + duration(Math.abs(seconds));
  }

  function pct(n) {
    if (!isFinite(n)) return '0%';
    return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%';
  }

  function currencyDecimals(code) {
    var cur = CURRENCIES.filter(function (c) { return c.code === code; })[0];
    return cur ? cur.decimals : 2;
  }

  /* The plan: each item's window, its cost, and its share of the booked time. */
  function planRows(input, burnSecond) {
    var cursor = 0;
    var total = input.plannedMinutes * 60;
    return input.agenda.map(function (item, i) {
      var secs = item.minutes * 60;
      var row = {
        index: i,
        id: item.id,
        title: item.title,
        minutes: item.minutes,
        seconds: secs,
        startSec: cursor,
        endSec: cursor + secs,
        plannedCost: secs * burnSecond,
        share: total > 0 ? (secs / total) * 100 : 0,
        color: ITEM_COLORS[i % ITEM_COLORS.length],
        railColor: RAIL_COLORS[i % RAIL_COLORS.length]
      };
      cursor += secs;
      return row;
    });
  }

  function compute(raw) {
    var input = normalize(raw);
    var rateLoaded = loadedRate(input);
    var burnSecond = (input.attendees * rateLoaded) / 3600;
    var burnMinute = burnSecond * 60;

    var plannedSeconds = input.plannedMinutes * 60;
    var plannedTotal = plannedSeconds * burnSecond;

    var rows = planRows(input, burnSecond);
    var plannedAgendaMinutes = rows.reduce(function (a, r) { return a + r.minutes; }, 0);
    var plannedAgendaSeconds = plannedAgendaMinutes * 60;

    /* Attribution. A closed item owns the time from the previous mark to its own
       mark; the item still open owns the time since the last mark. That means
       the actual minutes always add up to the clock, with nothing invented —
       and an item nobody closed keeps absorbing time, which is exactly what the
       minutes should show. The plan windows stay where the agenda put them, so
       "past this time box" means what it says. */
    var elapsed = input.elapsed;
    var closed = input.marks.length;
    rows.forEach(function (row, i) {
      if (i < closed) {
        row.actualSeconds = i === 0 ? input.marks[0] : Math.max(0, input.marks[i] - input.marks[i - 1]);
      } else if (i === closed) {
        /* Before the clock starts nothing has been spent on any box: an empty
           table with a "0 min" in it reads as a measurement that was taken. */
        row.actualSeconds = (elapsed > 0 || closed > 0)
          ? Math.max(0, elapsed - (closed ? input.marks[closed - 1] : 0))
          : null;
      } else {
        row.actualSeconds = null;
      }
      row.actualMinutes = row.actualSeconds === null ? null : row.actualSeconds / 60;
      row.actualCost = row.actualSeconds === null ? null : row.actualSeconds * burnSecond;
      row.deltaSeconds = row.actualSeconds === null ? null : row.actualSeconds - row.seconds;
      row.cost = row.plannedCost;
    });

    /* The box being worked in is the first one that has not been closed. The
       clock can run past its time box; that is a number the page shows rather
       than something it hides by moving the agenda along. */
    var activeIndex = Math.min(closed, rows.length - 1);
    var activeRow = rows[activeIndex] || null;
    var inItemLeftSeconds = activeRow ? activeRow.endSec - elapsed : 0;

    rows.forEach(function (row, i) {
      if (i < closed) row.status = 'done';
      else if (i === activeIndex && closed < rows.length) row.status = 'active';
      else row.status = 'pending';
    });

    /* Schedule lag: how far past the plan the last closed item ended. */
    var lagSeconds = closed ? input.marks[closed - 1] - rows[closed - 1].endSec : 0;

    var cost = elapsed * burnSecond;
    var overrunSeconds = Math.max(0, elapsed - plannedSeconds);
    var overrunCost = overrunSeconds * burnSecond;
    var remainingSeconds = Math.max(0, plannedSeconds - elapsed);

    var recurrence = RECURRENCE[input.recurrence];
    /* Per year, a recurring meeting is priced at what this one has cost so far
       once the meter has run for a minute, and at its booked length before that
       — a yearly figure extrapolated from four seconds is noise, not a budget.
       Person-hours follow the same basis, so the two never disagree. */
    var basisSeconds = elapsed >= 60 ? elapsed : plannedSeconds;
    var perMeeting = basisSeconds * burnSecond;
    var perMeetingBasis = elapsed >= 60 ? 'actual' : 'planned';
    var yearlyCost = perMeeting * recurrence.perYear;
    var yearlySeconds = basisSeconds * recurrence.perYear;
    var yearlyPersonHours = (input.attendees * yearlySeconds) / 3600;

    var personHours = (input.attendees * elapsed) / 3600;
    var personHoursPlanned = (input.attendees * plannedSeconds) / 3600;

    var warnings = [];
    if (elapsed > plannedSeconds + 1) {
      warnings.push({
        level: 'warn',
        text: 'Past the booked end by ' + duration(overrunSeconds) + ' \u2014 ' + money(overrunCost, input.currency) +
          ' beyond the ' + money(plannedTotal, input.currency) + ' you planned to spend.'
      });
    }
    if (lagSeconds > 30) {
      warnings.push({
        level: 'warn',
        text: 'Item ' + closed + ' (\u201c' + (rows[closed - 1].title || 'untitled') + '\u201d) closed ' +
          duration(lagSeconds) + ' after its time box, so everything after it starts late.'
      });
    }
    if (plannedAgendaMinutes > 0 && Math.abs(plannedAgendaMinutes - input.plannedMinutes) >= 1) {
      warnings.push({
        level: plannedAgendaMinutes > input.plannedMinutes ? 'warn' : 'info',
        text: 'The agenda fills ' + duration(plannedAgendaSeconds) + ' but the meeting is booked for ' +
          duration(plannedSeconds) + (plannedAgendaMinutes > input.plannedMinutes
            ? ' \u2014 ' + duration(plannedAgendaSeconds - plannedSeconds) + ' of agenda has nowhere to go.'
            : ' \u2014 ' + duration(plannedSeconds - plannedAgendaSeconds) + ' is unallocated.')
      });
    }
    if (rateLoaded > 1500 && currencyDecimals(input.currency) === 2) {
      warnings.push({ level: 'info', text: 'A loaded rate of ' + money(rateLoaded, input.currency) + ' an hour looks like a day rate or a monthly salary. Check the figure and the currency.' });
    }
    if (elapsed === 0) {
      warnings.push({ level: 'info', text: 'Press Start when the meeting begins: the meter runs against the agenda and the booked length.' });
    }

    var decisionLines = splitLines(input.decisions);
    var actionLines = splitLines(input.actions);

    return {
      input: input,
      currency: input.currency,
      loadedRate: rateLoaded,
      burnSecond: burnSecond,
      burnMinute: burnMinute,
      plannedSeconds: plannedSeconds,
      plannedTotal: plannedTotal,
      elapsed: elapsed,
      cost: cost,
      remainingSeconds: remainingSeconds,
      overrunSeconds: overrunSeconds,
      overrunCost: overrunCost,
      overrunRatio: plannedSeconds > 0 ? (elapsed / plannedSeconds) * 100 : 0,
      personHours: personHours,
      personHoursPlanned: personHoursPlanned,
      attendeeMinutes: input.attendees * elapsed / 60,
      projection: elapsed > 0 ? cost : plannedTotal,
      projectionBasis: elapsed > 0 ? 'so far' : 'booked',
      agenda: {
        rows: rows,
        plannedMinutes: plannedAgendaMinutes,
        plannedSeconds: plannedAgendaSeconds,
        deltaMinutes: plannedAgendaMinutes - input.plannedMinutes,
        activeIndex: activeIndex,
        activeNumber: activeIndex + 1,
        activeRow: activeRow,
        inItemLeftSeconds: inItemLeftSeconds,
        closed: closed,
        lagSeconds: lagSeconds,
        remainingItems: Math.max(0, rows.length - closed - 1),
        remainingPlannedSeconds: rows.reduce(function (a, r, i) {
          return i >= closed ? a + r.seconds : a;
        }, 0)
      },
      recurrence: recurrence,
      perMeeting: perMeeting,
      perMeetingBasis: perMeetingBasis,
      yearlyCost: yearlyCost,
      yearlySeconds: yearlySeconds,
      yearlyPersonHours: yearlyPersonHours,
      yearlyBasis: perMeetingBasis,
      decisions: decisionLines,
      actions: actionLines,
      warnings: warnings
    };
  }

  function splitLines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (line) { return line.replace(/^\s*[-*\u2022]\s*/, '').trim(); })
      .filter(function (line) { return line.length > 0; })
      .slice(0, 40);
  }

  function padRight(s, n) {
    s = String(s);
    while (s.length < n) s += ' ';
    return s;
  }

  function padLeft(s, n) {
    s = String(s);
    while (s.length < n) s = ' ' + s;
    return s;
  }

  /* The downloaded minutes and the copied text are the same string, so a paste
     and a screenshot of the file cannot disagree. */
  function toText(result, options) {
    var opts = options || {};
    var i = result.input;
    var m = function (n) { return money(n, result.currency); };
    var when = opts.date || new Date().toISOString().slice(0, 10);
    var lines = [];

    lines.push('MEETING MINUTES \u2014 ' + (i.title.trim() || 'Untitled meeting'));
    lines.push(when + ' \u00b7 booked ' + duration(result.plannedSeconds) +
      ' \u00b7 ran ' + duration(result.elapsed) +
      (result.elapsed > result.plannedSeconds ? ' (' + signedDuration(result.overrunSeconds) + ')' : ''));
    lines.push('');
    lines.push('ATTENDEES AND COST');
    lines.push('  ' + i.attendees + ' people at ' + m(i.rate) + '/h, loaded \u00d7' + round(i.overhead, 2) +
      ' = ' + m(result.loadedRate) + '/h');
    lines.push('  ' + m(result.burnMinute) + ' a minute \u00b7 ' + m(result.cost) + ' spent \u00b7 ' +
      round(result.personHours, 2) + ' person-hours');
    lines.push('  Booked total ' + m(result.plannedTotal) +
      (result.elapsed > result.plannedSeconds ? ' \u00b7 overrun ' + m(result.overrunCost) : ''));
    lines.push('  At ' + result.recurrence.label.toLowerCase() + ': ' + m(result.yearlyCost) + ' a year (' +
      round(result.yearlySeconds / 3600, 1) + ' hours)');
    lines.push('');
    lines.push('AGENDA \u2014 planned against actual');
    result.agenda.rows.forEach(function (row, idx) {
      var actual = row.actualSeconds === null ? '\u2014' : duration(row.actualSeconds);
      var delta = row.actualSeconds === null ? '' : (row.deltaSeconds > 30 ? '  (+' + duration(row.deltaSeconds) + ')' :
        row.deltaSeconds < -30 ? '  (\u2212' + duration(-row.deltaSeconds) + ')' : '');
      lines.push('  ' + padRight((idx + 1) + '. ' + (row.title || 'Untitled'), 34) +
        padLeft(duration(row.seconds), 9) + padLeft(actual, 11) + delta);
    });
    lines.push('  ' + padRight('Agenda total', 34) + padLeft(duration(result.agenda.plannedSeconds), 9) +
      padLeft(duration(result.elapsed), 11));
    lines.push('');
    lines.push('DECISIONS');
    if (result.decisions.length) {
      result.decisions.forEach(function (d) { lines.push('  - ' + d); });
    } else {
      lines.push('  (none recorded)');
    }
    lines.push('');
    lines.push('ACTIONS');
    if (result.actions.length) {
      result.actions.forEach(function (a) { lines.push('  - ' + a); });
    } else {
      lines.push('  (none recorded)');
    }
    lines.push('');
    lines.push('Cost is an estimate from the blended rate and overhead entered, not an');
    lines.push('accounting figure. Minutes generated in the browser at');
    lines.push('wlalsrb1109-ctrl.github.io/meeting-cost-calculator');
    return lines.join('\n');
  }

  return {
    CURRENCIES: CURRENCIES,
    RECURRENCE: RECURRENCE,
    PRESETS: PRESETS,
    DEFAULTS: DEFAULTS,
    DEFAULT_AGENDA: DEFAULT_AGENDA,
    ITEM_COLORS: ITEM_COLORS,
    RAIL_COLORS: RAIL_COLORS,
    MAX_SECONDS: MAX_SECONDS,
    normalize: normalize,
    compute: compute,
    money: money,
    clock: clock,
    duration: duration,
    signedDuration: signedDuration,
    pct: pct,
    round: round,
    toText: toText
  };
}));
