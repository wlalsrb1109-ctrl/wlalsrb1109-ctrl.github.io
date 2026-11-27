"""Numeric unit tests for assets/js/calc.js, executed in QuickJS.

The same file runs in the browser; the formatter is implemented without Intl so the
output is identical in every engine, which is what these checks pin down.
"""
import os
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

ctx = quickjs.Context()
ctx.eval(open("assets/js/calc.js", encoding="utf-8").read())
ctx.eval("""
var R = {};
function near(a, b, tol) { return Math.abs(a - b) <= (tol === undefined ? 0.01 : tol); }
function check(name, cond, detail) { R[name] = cond ? "ok" : ("FAIL " + JSON.stringify(detail)); }
""")

TESTS = [
    # ---- number parsing
    ("num '1,234.56'", "near(QCKCalc.num('1,234.56'), 1234.56)"),
    ("num '1.234,56'", "near(QCKCalc.num('1.234,56'), 1234.56)"),
    ("num '€ 1 200'", "near(QCKCalc.num('€ 1 200'), 1200)"),
    ("num '' is 0", "QCKCalc.num('') === 0"),
    ("num null is 0", "QCKCalc.num(null) === 0"),
    # ---- rounding
    ("round 1.005 -> 1.01", "QCKCalc.round(1.005, 2) === 1.01"),
    ("round 2.675 -> 2.68", "QCKCalc.round(2.675, 2) === 2.68"),
    ("round 0.1+0.2", "QCKCalc.round(0.1 + 0.2, 2) === 0.3"),
    # ---- money formatting (no Intl dependency)
    ("format USD", "QCKCalc.formatMoney(3230, 'USD') === '$3,230.00'"),
    ("format EUR", "QCKCalc.formatMoney(1234.5, 'EUR') === '€1,234.50'"),
    ("format GBP", "QCKCalc.formatMoney(0.5, 'GBP') === '£0.50'"),
    ("format KRW has no decimals", "QCKCalc.formatMoney(1200000, 'KRW') === '₩1,200,000'"),
    ("format JPY has no decimals", "QCKCalc.formatMoney(150000, 'JPY') === '¥150,000'"),
    ("format CHF falls back to the code", "QCKCalc.formatMoney(1234.5, 'CHF') === 'CHF 1,234.50'"),
    ("format negative uses a true minus", "QCKCalc.formatMoney(-1234.5, 'USD') === '−$1,234.50'"),
    ("format rounds half up", "QCKCalc.formatMoney(1.005, 'USD') === '$1.01'"),
    # ---- quote totals
    ("quote subtotal",
     "var t = QCKCalc.computeQuote([{qty:1,rate:4200},{qty:20,rate:85}],{}); near(t.subtotal, 5900) && near(t.total, 5900)"),
    ("quote line amounts",
     "var t = QCKCalc.computeQuote([{qty:3,rate:33.33}],{}); near(t.lineAmounts[0], 99.99)"),
    ("percent discount then tax",
     "var t = QCKCalc.computeQuote([{qty:1,rate:5900}],{discountType:'percent',discountValue:10,taxRate:20}); "
     "near(t.discount,590) && near(t.net,5310) && near(t.tax,1062) && near(t.total,6372)"),
    ("fixed discount",
     "var t = QCKCalc.computeQuote([{qty:1,rate:5900}],{discountType:'amount',discountValue:900}); near(t.total,5000)"),
    ("discount cannot exceed the subtotal",
     "var t = QCKCalc.computeQuote([{qty:1,rate:500}],{discountType:'amount',discountValue:900}); near(t.discount,500) && near(t.total,0)"),
    ("no items totals zero",
     "var t = QCKCalc.computeQuote([],{}); t.total === 0 && t.lineAmounts.length === 0"),
    ("decimal quantities",
     "var t = QCKCalc.computeQuote([{qty:7.5,rate:80}],{}); near(t.subtotal,600)"),
    ("tax rate is clamped to 100",
     "var t = QCKCalc.computeQuote([{qty:1,rate:100}],{taxRate:250}); near(t.tax,100) && near(t.total,200)"),
    # ---- milestone schedule
    ("50/50 splits the total",
     "var s = QCKCalc.computeSchedule(4374,[{name:'Deposit',percent:50},{name:'Final',percent:50}]); "
     "s.balanced && near(s.rows[0].amount,2187) && near(s.rows[1].amount,2187) && near(s.amountTotal,4374)"),
    ("100 % still adds up after rounding",
     "var s = QCKCalc.computeSchedule(0.05,[{percent:50},{percent:50}]); s.balanced && near(s.amountTotal,0.05,0.0001)"),
    ("33.33 x3 is short by a cent",
     "var s = QCKCalc.computeSchedule(100,[{percent:33.33},{percent:33.33},{percent:33.33}]); !s.balanced && near(s.unallocatedPercent,0.01)"),
    ("33.33/33.33/33.34 lands on 100 %",
     "var s = QCKCalc.computeSchedule(100,[{percent:33.33},{percent:33.33},{percent:33.34}]); s.balanced && near(s.amountTotal,100)"),
    ("unallocated share is reported",
     "var s = QCKCalc.computeSchedule(1000,[{percent:60},{percent:30}]); !s.balanced && near(s.unallocatedPercent,10) && near(s.unallocatedAmount,100)"),
    ("empty schedule", "var s = QCKCalc.computeSchedule(1000,[]); s.rows.length === 0 && !s.balanced && near(s.unallocatedPercent,100)"),
    ("zero total schedule", "var s = QCKCalc.computeSchedule(0,[{percent:50},{percent:50}]); s.balanced && near(s.amountTotal,0)"),
    ("negative percentages are ignored",
     "var s = QCKCalc.computeSchedule(1000,[{percent:-20},{percent:100}]); near(s.rows[0].amount,0)"),
    ("deposit is the first milestone", "near(QCKCalc.depositOf(4000,[{percent:25},{percent:75}]),1000)"),
    # ---- balancing helper
    ("fillToHundred closes a 60/30 split",
     "var m = QCKCalc.fillToHundred([{percent:60},{percent:30}]); near(m[0].percent,60) && near(m[1].percent,40)"),
    ("fillToHundred can target the first milestone",
     "var m = QCKCalc.fillToHundred([{percent:30},{percent:30},{percent:30}],0); near(m[0].percent,40)"),
    ("fillToHundred leaves a balanced plan alone",
     "var m = QCKCalc.fillToHundred([{percent:50},{percent:50}]); near(m[1].percent,50)"),
    # ---- dates
    ("addDays across a year boundary", "QCKCalc.addDays('2026-12-20',30) === '2027-01-19'"),
    ("addWeeks", "QCKCalc.addWeeks('2026-11-28',6) === '2027-01-09'"),
    ("addDays with no date", "QCKCalc.addDays('',10) === ''"),
    ("daysBetween", "QCKCalc.daysBetween('2026-11-28','2026-12-28') === 30"),
    ("prettyDate", "QCKCalc.prettyDate('2027-01-09') === '09 Jan 2027'"),
    ("prettyDate of junk", "QCKCalc.prettyDate('not-a-date') === ''"),
    ("parseISO rejects a short string", "QCKCalc.parseISO('2026-1-9') === null"),
]

import json

for name, expr in TESTS:
    ctx.eval(
        "R[%s] = (function(){ try { var __v = eval(%s); return __v === true ? 'ok' : ('FAIL ' + JSON.stringify(__v)); } catch (e) { return 'ERR ' + e; } })()"
        % (json.dumps(name), json.dumps(expr))
    )

res = ctx.eval("JSON.stringify(R)")

data = json.loads(res)
failed = 0
for name, ok in data.items():
    if ok == "ok":
        print("  . %-52s ok" % name)
    else:
        failed += 1
        print("  x %-52s %s" % (name, ok))

print()
print("%d calculation checks, %d failed" % (len(data), failed))
sys.exit(1 if failed else 0)
