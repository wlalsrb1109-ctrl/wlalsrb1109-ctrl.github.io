/*!
 * calc.js — pure calculation engine for Quote & SOW Kit.
 * No DOM access. Safe to test in any JS engine (tools/test_calc.py, QuickJS).
 * Exposes window.QCKCalc in the browser.
 */
(function (root) {
  'use strict';

  var ZERO_DECIMAL = { JPY: 1, KRW: 1, VND: 1, CLP: 1, ISK: 1 };

  var SYMBOL = {
    USD: '$', EUR: '€', GBP: '£', JPY: '¥', KRW: '₩', CAD: 'CA$', AUD: 'A$',
    INR: '₹', NZD: 'NZ$', SGD: 'S$', BRL: 'R$', MXN: 'MX$'
  };

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (v === null || v === undefined) return 0;
    var s = String(v).replace(/[^\d.,\-]/g, '').trim();
    if (!s) return 0;
    // "1,234.56" -> 1234.56 ; "1.234,56" (comma decimal) -> 1234.56
    if (s.indexOf(',') > -1 && s.indexOf('.') > -1) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (s.indexOf(',') > -1) {
      s = (s.split(',').length === 2 && s.split(',')[1].length === 2) ? s.replace(',', '.') : s.replace(/,/g, '');
    }
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function decimalsFor(currency) {
    return ZERO_DECIMAL[String(currency || '').toUpperCase()] ? 0 : 2;
  }

  function round(n, d) {
    var p = Math.pow(10, d === undefined ? 2 : d);
    var v = n * p;
    // guard against binary float drift (1.005 -> 1.01)
    var r = Math.round(Math.abs(v) + 1e-9) * (v < 0 ? -1 : 1);
    return r / p;
  }

  function group(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /** "$3,230.00" — deterministic across browsers, print and tests. */
  function formatMoney(amount, currency) {
    var cur = String(currency || 'USD').toUpperCase();
    var d = decimalsFor(cur);
    var value = round(amount, d);
    var sign = value < 0 ? '−' : '';
    var fixed = Math.abs(value).toFixed(d);
    var parts = fixed.split('.');
    var sym = SYMBOL[cur];
    var body = group(parts[0]) + (d ? '.' + parts[1] : '');
    return sym ? sign + sym + body : sign + cur + ' ' + body;
  }

  function formatNumber(value, d) {
    var v = round(value, d === undefined ? 2 : d);
    var parts = String(Math.abs(v).toFixed(d === undefined ? 2 : d)).split('.');
    var out = group(parts[0]) + (parts.length > 1 ? '.' + parts[1] : '');
    return (v < 0 ? '−' : '') + out;
  }

  /* ---------------- dates (ISO yyyy-mm-dd in, human text out) ---------------- */

  function parseISO(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function toISO(d) {
    if (!d) return '';
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }

  function addDays(iso, days) {
    var d = parseISO(iso);
    if (!d) return '';
    d.setDate(d.getDate() + Number(days || 0));
    return toISO(d);
  }

  function addWeeks(iso, weeks) {
    return addDays(iso, Number(weeks || 0) * 7);
  }

  function daysBetween(fromISO, toISO) {
    var a = parseISO(fromISO);
    var b = parseISO(toISO);
    if (!a || !b) return null;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  /** "19 Jan 2027" — deterministic, locale-independent. */
  function prettyDate(iso) {
    var d = parseISO(iso);
    if (!d) return '';
    var day = d.getDate();
    return (day < 10 ? '0' : '') + day + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* ---------------- quote totals ---------------- */

  /**
   * items: [{ qty, rate }]
   * opts:  { discountType: 'none'|'percent'|'amount', discountValue, taxRate }
   * Tax is charged on the discounted amount, the way quotes are normally written.
   */
  function computeQuote(items, opts) {
    opts = opts || {};
    var list = items || [];
    var lineAmounts = [];
    var subtotal = 0;
    for (var i = 0; i < list.length; i++) {
      var amount = round(num(list[i].qty) * num(list[i].rate), 2);
      lineAmounts.push(amount);
      subtotal = round(subtotal + amount, 2);
    }

    var type = opts.discountType || 'none';
    var dv = Math.max(0, num(opts.discountValue));
    var discount = 0;
    if (type === 'percent') discount = round(subtotal * (Math.min(100, dv) / 100), 2);
    else if (type === 'amount') discount = Math.min(round(dv, 2), subtotal);
    discount = round(discount, 2);

    var net = round(subtotal - discount, 2);
    var taxRate = Math.min(100, Math.max(0, num(opts.taxRate)));
    var tax = round(net * (taxRate / 100), 2);
    var total = round(net + tax, 2);

    return {
      lineAmounts: lineAmounts,
      subtotal: subtotal,
      discount: discount,
      net: net,
      taxRate: taxRate,
      tax: tax,
      total: total
    };
  }

  /* ---------------- milestone payment schedule ---------------- */

  /**
   * milestones: [{ name, percent, trigger, date }]
   * Amounts follow the percentages; when the percentages add up to 100 the
   * rounding pennies are absorbed by the last milestone so the parts equal the
   * total exactly. Returns unallocated percentage (0 when balanced).
   */
  function computeSchedule(total, milestones) {
    var list = milestones || [];
    var t = Math.max(0, round(num(total), 2));
    var rows = [];
    var percentTotal = 0;
    var amountTotal = 0;
    var lastWithAmount = -1;

    for (var i = 0; i < list.length; i++) {
      var pct = Math.max(0, round(num(list[i].percent), 2));
      var amount = round(t * (pct / 100), 2);
      rows.push({
        name: String(list[i].name || ''),
        percent: pct,
        amount: amount,
        trigger: String(list[i].trigger || ''),
        date: String(list[i].date || '')
      });
      percentTotal = round(percentTotal + pct, 2);
      amountTotal = round(amountTotal + amount, 2);
      if (pct > 0) lastWithAmount = i;
    }

    var balanced = Math.abs(percentTotal - 100) < 0.005;
    if (balanced && lastWithAmount > -1 && Math.abs(amountTotal - t) >= 0.005) {
      rows[lastWithAmount].amount = round(rows[lastWithAmount].amount + (t - amountTotal), 2);
      amountTotal = t;
    }

    return {
      rows: rows,
      percentTotal: percentTotal,
      amountTotal: amountTotal,
      total: t,
      balanced: balanced,
      unallocatedPercent: balanced ? 0 : round(100 - percentTotal, 2),
      unallocatedAmount: balanced ? 0 : round(t - amountTotal, 2)
    };
  }

  /** The deposit a freelancer asks for up front: first milestone, else 0. */
  function depositOf(total, milestones) {
    var s = computeSchedule(total, milestones);
    return s.rows.length ? s.rows[0].amount : 0;
  }

  /**
   * Give the missing percentage to the chosen milestone (default: the last one)
   * so the schedule always lands on exactly 100%.
   */
  function fillToHundred(milestones, index) {
    var list = (milestones || []).map(function (m) {
      return { name: m.name, percent: num(m.percent), trigger: m.trigger, date: m.date };
    });
    if (!list.length) return list;
    var sum = 0;
    for (var i = 0; i < list.length; i++) sum += list[i].percent;
    var gap = round(100 - sum, 2);
    var target = (index == null || index < 0 || index >= list.length) ? list.length - 1 : index;
    list[target].percent = round(Math.max(0, list[target].percent + gap), 2);
    return list;
  }

  var API = {
    num: num,
    round: round,
    decimalsFor: decimalsFor,
    formatMoney: formatMoney,
    formatNumber: formatNumber,
    parseISO: parseISO,
    toISO: toISO,
    addDays: addDays,
    addWeeks: addWeeks,
    daysBetween: daysBetween,
    prettyDate: prettyDate,
    computeQuote: computeQuote,
    computeSchedule: computeSchedule,
    depositOf: depositOf,
    fillToHundred: fillToHundred
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.QCKCalc = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
