/*!
 * shift-core.js — the arithmetic behind Shift Pay.
 *
 * Pure functions: no DOM, no storage, no network. Everything the page shows is
 * computed here from the numbers the visitor typed, so the same inputs always
 * produce the same answer and the answer can be tested on its own.
 *
 * The model, in one paragraph: a week is described as regular hours, overtime
 * hours, night hours and holiday hours. Regular hours pay 1x. Overtime pays the
 * overtime multiplier. Holiday hours pay the holiday multiplier. Night hours
 * are a subset of the hours above and add only the night premium on top, which
 * is how a night shift is described in every contract that pays one. Paid
 * breaks add hours at 1x. A weekly holiday allowance (Korea) adds up to eight
 * hours at 1x once the week reaches 15 hours. The week is then multiplied by
 * 52/12 to give a month and by 52 to give a year.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SHIFT = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WEEKS_PER_MONTH = 52 / 12;

  var CURRENCIES = [
    { code: 'USD', label: 'US dollar', symbol: '$', decimals: 2 },
    { code: 'KRW', label: 'Korean won', symbol: '\u20a9', decimals: 0 },
    { code: 'EUR', label: 'Euro', symbol: '\u20ac', decimals: 2 },
    { code: 'GBP', label: 'Pound sterling', symbol: '\u00a3', decimals: 2 },
    { code: 'AUD', label: 'Australian dollar', symbol: 'A$', decimals: 2 },
    { code: 'CAD', label: 'Canadian dollar', symbol: 'C$', decimals: 2 },
    { code: 'NZD', label: 'New Zealand dollar', symbol: 'NZ$', decimals: 2 },
    { code: 'SGD', label: 'Singapore dollar', symbol: 'S$', decimals: 2 },
    { code: 'JPY', label: 'Japanese yen', symbol: '\u00a5', decimals: 0 },
    { code: 'PHP', label: 'Philippine peso', symbol: '\u20b1', decimals: 2 },
    { code: 'INR', label: 'Indian rupee', symbol: '\u20b9', decimals: 0 },
    { code: 'ZAR', label: 'South African rand', symbol: 'R', decimals: 2 }
  ];

  /* Presets are starting points, not law. Each one sets what a contract in that
   * country usually contains; every field stays editable and the page says so. */
  var PRESETS = {
    global: {
      label: 'Global default',
      note: 'A plain contract: 40 hours, overtime at 1.5x, a 50% night premium on hours worked between 22:00 and 06:00, and holiday hours at 1.5x.',
      values: {
        currency: 'USD', basis: 'hourly', hourlyRate: 20, monthlySalary: 3466.67, monthlyHours: 173.33,
        daysPerWeek: 5, regularHours: 40, overtimeHours: 5, nightHours: 0, holidayHours: 0,
        paidBreakMinutes: 30, otMultiplier: 1.5, nightPremium: 0.5, holidayMultiplier: 1.5,
        weeklyHoliday: false, socialRate: 0, taxRate: 0, otherRate: 0, weeklyCap: 0, nightFrom: 22, nightTo: 6
      }
    },
    kr: {
      label: 'Korea · \uadfc\ub85c\uae30\uc900\ubc95',
      note: 'Labour Standards Act: overtime 50%, night work 22:00-06:00 another 50%, holiday work 50% (150% in total), weekly holiday allowance for a week of 15 hours or more, and the 52-hour week.',
      values: {
        currency: 'KRW', basis: 'hourly', hourlyRate: 12000, monthlySalary: 2508000, monthlyHours: 209,
        daysPerWeek: 5, regularHours: 40, overtimeHours: 8, nightHours: 8, holidayHours: 0,
        paidBreakMinutes: 60, otMultiplier: 1.5, nightPremium: 0.5, holidayMultiplier: 1.5,
        weeklyHoliday: true, socialRate: 9.4, taxRate: 0, otherRate: 0, weeklyCap: 52, nightFrom: 22, nightTo: 6
      }
    },
    us: {
      label: 'US · FLSA',
      note: 'Federal rule: 1.5x for hours past 40 in a workweek. No federal night or holiday premium, so those fields start at zero — a contract or a state law may add them.',
      values: {
        currency: 'USD', basis: 'hourly', hourlyRate: 22, monthlySalary: 3813.33, monthlyHours: 173.33,
        daysPerWeek: 5, regularHours: 40, overtimeHours: 6, nightHours: 0, holidayHours: 0,
        paidBreakMinutes: 0, otMultiplier: 1.5, nightPremium: 0, holidayMultiplier: 1,
        weeklyHoliday: false, socialRate: 7.65, taxRate: 0, otherRate: 0, weeklyCap: 0, nightFrom: 22, nightTo: 6
      }
    },
    uk: {
      label: 'UK · typical contract',
      note: 'A common UK contract: 37.5 hours, overtime at 1.5x. Statutory holiday pay is normal pay, and night work carries a premium only where the contract says so.',
      values: {
        currency: 'GBP', basis: 'hourly', hourlyRate: 13.5, monthlySalary: 2193.75, monthlyHours: 162.5,
        daysPerWeek: 5, regularHours: 37.5, overtimeHours: 4, nightHours: 0, holidayHours: 0,
        paidBreakMinutes: 0, otMultiplier: 1.5, nightPremium: 0, holidayMultiplier: 1,
        weeklyHoliday: false, socialRate: 8, taxRate: 0, otherRate: 0, weeklyCap: 48, nightFrom: 22, nightTo: 6
      }
    }
  };

  var DEFAULTS = {
    preset: 'global', currency: 'USD', basis: 'hourly',
    hourlyRate: 20, monthlySalary: 3466.67, monthlyHours: 173.33,
    daysPerWeek: 5, regularHours: 40, overtimeHours: 5, nightHours: 0, holidayHours: 0,
    paidBreakMinutes: 30, otMultiplier: 1.5, nightPremium: 0.5, holidayMultiplier: 1.5,
    weeklyHoliday: false, socialRate: 0, taxRate: 0, otherRate: 0,
    weeklyCap: 0, nightFrom: 22, nightTo: 6
  };

  var COMPONENT_COLORS = {
    base: '#111827',
    overtime: '#047857',
    night: '#6b7280',
    holiday: '#b45309',
    breaks: '#a8b3a9',
    weeklyHoliday: '#d6cfbf'
  };

  function toNumber(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback;
    var n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : fallback;
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  /* Everything that reaches compute() goes through here, so a paste of "abc",
   * a negative number or a 400-hour week cannot produce NaN or a negative pay. */
  function normalize(raw) {
    var src = raw || {};
    var out = {};

    out.preset = PRESETS[src.preset] ? src.preset : DEFAULTS.preset;
    out.currency = CURRENCIES.some(function (c) { return c.code === src.currency; }) ? src.currency : DEFAULTS.currency;
    out.basis = src.basis === 'salary' ? 'salary' : 'hourly';

    out.hourlyRate = clamp(toNumber(src.hourlyRate, 0), 0, 10000000);
    out.monthlySalary = clamp(toNumber(src.monthlySalary, 0), 0, 1000000000);
    out.monthlyHours = clamp(toNumber(src.monthlyHours, 173.33), 1, 744);

    out.daysPerWeek = clamp(toNumber(src.daysPerWeek, 5), 1, 7);
    out.regularHours = clamp(toNumber(src.regularHours, 0), 0, 168 - 0);
    out.overtimeHours = clamp(toNumber(src.overtimeHours, 0), 0, 168);
    out.nightHours = clamp(toNumber(src.nightHours, 0), 0, 168);
    out.holidayHours = clamp(toNumber(src.holidayHours, 0), 0, 168);
    out.paidBreakMinutes = clamp(toNumber(src.paidBreakMinutes, 0), 0, 480);

    out.otMultiplier = clamp(toNumber(src.otMultiplier, 1), 0, 4);
    out.nightPremium = clamp(toNumber(src.nightPremium, 0), 0, 4);
    out.holidayMultiplier = clamp(toNumber(src.holidayMultiplier, 1), 0, 4);

    out.weeklyHoliday = src.weeklyHoliday === true || src.weeklyHoliday === 'true' || src.weeklyHoliday === 1;
    out.socialRate = clamp(toNumber(src.socialRate, 0), 0, 100);
    out.taxRate = clamp(toNumber(src.taxRate, 0), 0, 100);
    out.otherRate = clamp(toNumber(src.otherRate, 0), 0, 100);

    out.weeklyCap = clamp(toNumber(src.weeklyCap, 0), 0, 168);
    out.nightFrom = clamp(toNumber(src.nightFrom, 22), 0, 23);
    out.nightTo = clamp(toNumber(src.nightTo, 6), 0, 23);

    return out;
  }

  function hourlyRateOf(input) {
    if (input.basis === 'salary') return input.monthlySalary / input.monthlyHours;
    return input.hourlyRate;
  }

  function money(n, currencyCode) {
    var cur = CURRENCIES.filter(function (c) { return c.code === currencyCode; })[0] || CURRENCIES[0];
    var digits = cur.decimals;
    var rounded = digits === 0 ? Math.round(n) : Math.round(n * 100) / 100;
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency', currency: cur.code, minimumFractionDigits: digits, maximumFractionDigits: digits
      }).format(rounded);
    } catch (e) {
      return cur.symbol + rounded.toFixed(digits);
    }
  }

  function compute(raw) {
    var input = normalize(raw);
    var rate = hourlyRateOf(input);

    var hoursWorked = input.regularHours + input.overtimeHours + input.holidayHours;
    var breakHours = (input.paidBreakMinutes / 60) * input.daysPerWeek;

    var weekly = {
      base: rate * input.regularHours,
      overtime: rate * input.otMultiplier * input.overtimeHours,
      night: rate * input.nightPremium * input.nightHours,
      holiday: rate * input.holidayMultiplier * input.holidayHours,
      breaks: rate * breakHours,
      weeklyHoliday: 0
    };

    /* Korea: a week of 15 hours or more earns one paid holiday, and the eight
     * hours are paid in proportion below a 40-hour week. Below 15 hours the
     * allowance does not apply, so it stays at zero rather than surprising
     * someone with a small number they are not owed. */
    var weeklyHolidayHours = 0;
    if (input.weeklyHoliday && hoursWorked >= 15) {
      weeklyHolidayHours = 8 * Math.min(1, hoursWorked / 40);
      weekly.weeklyHoliday = rate * weeklyHolidayHours;
    }

    var grossWeekly = weekly.base + weekly.overtime + weekly.night + weekly.holiday + weekly.breaks + weekly.weeklyHoliday;
    var grossMonthly = grossWeekly * WEEKS_PER_MONTH;
    var grossYearly = grossWeekly * 52;
    var grossDaily = input.daysPerWeek > 0 ? grossWeekly / input.daysPerWeek : 0;

    var deductionRates = {
      social: input.socialRate,
      tax: input.taxRate,
      other: input.otherRate
    };
    var deductions = {
      social: grossMonthly * deductionRates.social / 100,
      tax: grossMonthly * deductionRates.tax / 100,
      other: grossMonthly * deductionRates.other / 100
    };
    deductions.total = deductions.social + deductions.tax + deductions.other;
    deductions.rate = deductionRates.social + deductionRates.tax + deductionRates.other;

    var netMonthly = grossMonthly - deductions.total;

    var weeklyComponents = [
      { key: 'base', label: 'Regular hours', hours: input.regularHours, weekly: weekly.base },
      { key: 'overtime', label: 'Overtime', hours: input.overtimeHours, weekly: weekly.overtime },
      { key: 'night', label: 'Night premium', hours: input.nightHours, weekly: weekly.night },
      { key: 'holiday', label: 'Holiday hours', hours: input.holidayHours, weekly: weekly.holiday },
      { key: 'breaks', label: 'Paid breaks', hours: breakHours, weekly: weekly.breaks },
      { key: 'weeklyHoliday', label: 'Weekly holiday allowance', hours: weeklyHolidayHours, weekly: weekly.weeklyHoliday }
    ];
    var components = weeklyComponents.map(function (c) {
      return {
        key: c.key,
        label: c.label,
        hours: Math.round(c.hours * 100) / 100,
        weekly: c.weekly,
        monthly: c.weekly * WEEKS_PER_MONTH,
        share: grossWeekly > 0 ? (c.weekly / grossWeekly) * 100 : 0,
        color: COMPONENT_COLORS[c.key],
        amount: money(c.weekly, input.currency)
      };
    });

    var warnings = [];
    var totalScheduled = input.regularHours + input.overtimeHours;
    if (input.weeklyCap > 0 && totalScheduled > input.weeklyCap) {
      warnings.push({
        level: 'warn',
        text: 'Regular and overtime hours come to ' + round(totalScheduled) + ' h this week — ' +
          round(totalScheduled - input.weeklyCap) + ' h above the ' + round(input.weeklyCap) + '-hour cap this preset assumes.'
      });
    }
    if (input.nightHours > totalScheduled + input.holidayHours + 0.001) {
      warnings.push({
        level: 'warn',
        text: 'Night hours (' + round(input.nightHours) + ') are more than the hours worked (' + round(totalScheduled + input.holidayHours) +
          '). Night is a premium on hours already counted, not extra hours.'
      });
    }
    if (input.holidayHours > 0 && input.holidayMultiplier < 1) {
      warnings.push({ level: 'warn', text: 'Holiday hours pay less than 1x in this setup — check the multiplier.' });
    }
    if (input.weeklyHoliday && hoursWorked > 0 && hoursWorked < 15) {
      warnings.push({
        level: 'warn',
        text: 'The weekly holiday allowance is off for ' + round(hoursWorked) + ' hours: it needs a week of 15 hours or more.'
      });
    }
    if (hoursWorked === 0 && grossWeekly === 0) {
      warnings.push({ level: 'info', text: 'Enter the hours you work in a week and the pay appears here.' });
    }
    if (deductions.rate > 45) {
      warnings.push({ level: 'warn', text: 'Deductions take ' + round(deductions.rate) + '% of gross pay — higher than most payroll systems withhold.' });
    }
    if (rate > 0 && rate < 0.5) {
      warnings.push({ level: 'info', text: 'The hourly rate looks like a monthly figure. Check the rate and the currency.' });
    }

    var allInHourly = hoursWorked > 0 ? grossWeekly / hoursWorked : 0;

    return {
      input: input,
      rate: rate,
      hoursWorked: hoursWorked,
      breakHours: breakHours,
      weeklyHolidayHours: weeklyHolidayHours,
      weekly: weekly,
      grossWeekly: grossWeekly,
      grossMonthly: grossMonthly,
      grossYearly: grossYearly,
      grossDaily: grossDaily,
      deductions: deductions,
      netMonthly: netMonthly,
      netYearly: grossYearly - deductions.total * 12,
      allInHourly: allInHourly,
      components: components,
      warnings: warnings,
      currency: input.currency,
      weeksPerMonth: WEEKS_PER_MONTH
    };
  }

  function round(n, digits) {
    var f = Math.pow(10, digits === undefined ? 1 : digits);
    return Math.round(n * f) / f;
  }

  function pct(n) {
    return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%';
  }

  /* The printed page and the copy button share this text, so a screenshot of
   * one and a paste of the other cannot disagree. */
  function toText(result) {
    var i = result.input;
    var m = function (n) { return money(n, result.currency); };
    var lines = [];
    lines.push('SHIFT PAY — ' + (PRESETS[i.preset] ? PRESETS[i.preset].label.replace(' \u00b7 ', ' / ') : 'Custom'));
    lines.push('Generated ' + new Date().toISOString().slice(0, 10) + ' · wlalsrb1109-ctrl.github.io/shift-pay-calculator');
    lines.push('');
    lines.push('Rate');
    lines.push('  Hourly rate            ' + m(result.rate));
    if (i.basis === 'salary') {
      lines.push('  Monthly salary         ' + m(i.monthlySalary) + ' over ' + round(i.monthlyHours, 2) + ' h');
    }
    lines.push('');
    lines.push('A week');
    lines.push('  Regular hours          ' + round(i.regularHours, 2) + ' h at 1x');
    lines.push('  Overtime hours         ' + round(i.overtimeHours, 2) + ' h at ' + round(i.otMultiplier, 2) + 'x');
    lines.push('  Night hours            ' + round(i.nightHours, 2) + ' h, +' + round(i.nightPremium, 2) + 'x (' + i.nightFrom + ':00-' + pad(i.nightTo) + ':00)');
    lines.push('  Holiday hours          ' + round(i.holidayHours, 2) + ' h at ' + round(i.holidayMultiplier, 2) + 'x');
    lines.push('  Paid break             ' + round(i.paidBreakMinutes, 0) + ' min x ' + round(i.daysPerWeek, 0) + ' days');
    if (i.weeklyHoliday) lines.push('  Weekly holiday         ' + round(result.weeklyHolidayHours, 2) + ' h at 1x');
    lines.push('');
    lines.push('Pay');
    result.components.forEach(function (c) {
      if (c.weekly > 0 || c.key === 'base') {
        lines.push('  ' + padRight(c.label, 23) + padLeft(c.amount, 14) + '  ' + padLeft(pct(c.share), 6) + ' of the week');
      }
    });
    lines.push('  ' + padRight('Gross', 23) + padLeft(m(result.grossWeekly), 14) + '  per week');
    lines.push('  ' + padRight('', 23) + padLeft(m(result.grossMonthly), 14) + '  per month (x 52/12)');
    lines.push('  ' + padRight('', 23) + padLeft(m(result.grossYearly), 14) + '  per year');
    lines.push('');
    lines.push('Deductions (' + round(result.deductions.rate, 2) + '% of gross)');
    lines.push('  Social insurance       ' + padLeft(m(result.deductions.social), 14));
    lines.push('  Income tax             ' + padLeft(m(result.deductions.tax), 14));
    lines.push('  Other                  ' + padLeft(m(result.deductions.other), 14));
    lines.push('  ' + padRight('Net per month', 23) + padLeft(m(result.netMonthly), 14));
    lines.push('');
    lines.push('Estimates from the hours you entered. Tax and social-insurance rates are yours to');
    lines.push('check against a payslip; this is not tax advice.');
    return lines.join('\n');
  }

  function pad(n) {
    return String(Math.round(n)).padStart(2, '0');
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

  return {
    CURRENCIES: CURRENCIES,
    PRESETS: PRESETS,
    DEFAULTS: DEFAULTS,
    COMPONENT_COLORS: COMPONENT_COLORS,
    WEEKS_PER_MONTH: WEEKS_PER_MONTH,
    normalize: normalize,
    compute: compute,
    money: money,
    hourlyRateOf: hourlyRateOf,
    toText: toText,
    round: round,
    pct: pct
  };
}));
