#!/usr/bin/env python3
"""Unit tests for shift-core.js, run in a real browser engine.

    python3 shift-pay-calculator/tools/test_core.py

Each case is (name, javascript expression, expected), so a failure names the rule
that broke rather than a line number. Money is compared after rounding to two
places, because a float difference of 1e-12 is not a payroll error.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = os.path.join(HERE, "assets", "js", "shift-core.js")

passed = 0
failures = []


def check(page, name, expression, expected):
    global passed
    try:
        got = page.evaluate(expression)
    except Exception as exc:  # a thrown error is a failed test, not a stopped run
        failures.append((name, expected, "threw: %s" % str(exc).splitlines()[0]))
        return
    if isinstance(got, float) and isinstance(expected, (int, float)):
        same = abs(got - expected) < 0.005
    else:
        same = got == expected
    if same:
        passed += 1
    else:
        failures.append((name, expected, got))


def ok(condition, name):
    """A plain assertion on the source, counted with the browser cases."""
    global passed
    if condition:
        passed += 1
    else:
        failures.append((name, True, False))


def R(obj):
    """compute() and return the result, rounded where the test looks at money."""
    return "SHIFT.compute(%s)" % json.dumps(obj)


def field(obj, expr):
    return "(() => { const r = %s; return %s; })()" % (R(obj), expr)


def num(expr):
    return "(() => { const v = %s; return Math.round(v * 100) / 100; })()" % expr


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)
            page = browser.new_page()
            page.goto(base + "/shift-pay-calculator/about.html", wait_until="load")
            page.add_script_tag(path=CORE)
            assert page.evaluate("typeof window.SHIFT") == "object", "SHIFT did not load"

            PLAIN = {
                "currency": "USD", "basis": "hourly", "hourlyRate": 20, "daysPerWeek": 5,
                "regularHours": 40, "overtimeHours": 5, "nightHours": 0, "holidayHours": 0,
                "paidBreakMinutes": 30, "otMultiplier": 1.5, "nightPremium": 0.5,
                "holidayMultiplier": 1.5, "weeklyHoliday": False,
                "socialRate": 0, "taxRate": 0, "otherRate": 0
            }

            # ------------------------------------------------------------- a plain week
            check(page, "40 regular + 5 overtime + 2.5 break hours = 1000 a week",
                  num(field(PLAIN, "r.grossWeekly")), 1000)
            check(page, "a month is 52/12 weeks, not four",
                  num(field(PLAIN, "r.grossMonthly")), 4333.33)
            check(page, "the day figure divides the week by the days worked",
                  num(field(PLAIN, "r.grossDaily")), 200)
            check(page, "a year is 52 weeks",
                  num(field(PLAIN, "r.grossYearly")), 52000)
            check(page, "the overtime line is 5 h x 20 x 1.5",
                  num(field(PLAIN, "r.weekly.overtime")), 150)
            check(page, "paid break is 0.5 h x 5 days x 20",
                  num(field(PLAIN, "r.weekly.breaks")), 50)

            # ------------------------------------------------------- night is not extra hours
            NIGHT = dict(PLAIN, overtimeHours=0, paidBreakMinutes=0, nightHours=8)
            check(page, "eight night hours add a premium, not eight more hours",
                  num(field(NIGHT, "r.grossWeekly")), 880)
            check(page, "night premium is 8 h x 20 x 0.5",
                  num(field(NIGHT, "r.weekly.night")), 80)
            check(page, "hours worked excludes the night duplicate",
                  num(field(NIGHT, "r.hoursWorked")), 40)

            # ----------------------------------------------------------------- holiday hours
            HOL = dict(PLAIN, overtimeHours=0, paidBreakMinutes=0, holidayHours=8)
            check(page, "eight holiday hours at 1.5x = 240",
                  num(field(HOL, "r.weekly.holiday")), 240)
            HOL2 = dict(HOL, holidayMultiplier=2)
            check(page, "a 2x holiday multiplier doubles it",
                  num(field(HOL2, "r.weekly.holiday")), 320)

            # ------------------------------------------------------- weekly holiday allowance
            WH = dict(PLAIN, overtimeHours=0, paidBreakMinutes=0, weeklyHoliday=True)
            check(page, "a 40-hour week earns the full 8 holiday hours",
                  num(field(WH, "r.weeklyHolidayHours")), 8)
            check(page, "so the week is 40 h + 8 h at the rate",
                  num(field(WH, "r.grossWeekly")), 960)
            WH20 = dict(WH, regularHours=20)
            check(page, "a 20-hour week earns a proportional 4 hours",
                  num(field(WH20, "r.weeklyHolidayHours")), 4)
            check(page, "and the allowance is 4 h x 20",
                  num(field(WH20, "r.weekly.weeklyHoliday")), 80)
            WH10 = dict(WH, regularHours=10)
            check(page, "a 10-hour week earns nothing",
                  num(field(WH10, "r.weeklyHolidayHours")), 0)
            WH0 = dict(WH, regularHours=0)
            check(page, "the allowance is zero when no hours are entered",
                  num(field(WH0, "r.grossWeekly")), 0)

            # -------------------------------------------------------------------- deductions
            DED = dict(PLAIN, socialRate=9.4, taxRate=3, otherRate=0.6)
            check(page, "the rates add to 13%",
                  num(field(DED, "r.deductions.rate")), 13)
            check(page, "deductions are 13% of the monthly gross",
                  num(field(DED, "r.deductions.total")), 563.33)
            check(page, "net is gross minus deductions",
                  num(field(DED, "r.netMonthly")), 3770)

            # ------------------------------------------------------------------ salary basis
            SAL = {"currency": "KRW", "basis": "salary", "monthlySalary": 2090000, "monthlyHours": 209,
                   "regularHours": 40, "overtimeHours": 0, "daysPerWeek": 5,
                   "otMultiplier": 1.5, "nightPremium": 0.5, "holidayMultiplier": 1.5}
            check(page, "a salary over 209 hours is an hourly rate of 10,000",
                  num(field(SAL, "r.rate")), 10000)
            check(page, "and 40 hours a week is 1,733,333 a month",
                  num(field(SAL, "r.grossMonthly")), 1733333.33)

            # ----------------------------------------------------------------------- warnings
            LONG = dict(PLAIN, overtimeHours=13, weeklyCap=52)
            check(page, "53 scheduled hours raises the 52-hour warning",
                  field(LONG, "r.warnings.some(w => w.level === 'warn' && w.text.indexOf('52-hour') !== -1)"), True)
            OK52 = dict(PLAIN, overtimeHours=12, weeklyCap=52)
            check(page, "52 scheduled hours does not",
                  field(OK52, "r.warnings.some(w => w.text.indexOf('52-hour') !== -1)"), False)
            check(page, "night hours above the hours worked are flagged",
                  field(dict(PLAIN, nightHours=60), "r.warnings.some(w => w.text.indexOf('Night hours') !== -1)"), True)
            check(page, "a weekly allowance under 15 hours is flagged",
                  field(dict(PLAIN, regularHours=10, overtimeHours=0, weeklyHoliday=True), "r.warnings.some(w => w.text.indexOf('15 hours') !== -1)"), True)
            check(page, "an empty week produces the prompt, not an error",
                  field({}, "r.warnings.length > 0 && r.grossWeekly === 0"), True)
            check(page, "an empty week has no NaN anywhere",
                  field({}, "isFinite(r.grossMonthly) && isFinite(r.netMonthly) && isFinite(r.deductions.total)"), True)

            # ------------------------------------------------------------------- normalising
            check(page, "a negative rate is clamped to zero",
                  field(dict(PLAIN, hourlyRate=-5), "r.rate"), 0)
            check(page, "garbage in a number field does not become NaN",
                  "(() => { const r = SHIFT.compute({hourlyRate: 'abc', regularHours: 'x'}); return isFinite(r.grossWeekly); })()", True)
            check(page, "days per week is clamped into 1-7",
                  field(dict(PLAIN, daysPerWeek=0), "r.input.daysPerWeek"), 1)
            check(page, "a multiplier is clamped at 4",
                  field(dict(PLAIN, nightPremium=99), "r.input.nightPremium"), 4)
            check(page, "an unknown currency falls back to USD",
                  field(dict(PLAIN, currency='XYZ'), "r.currency"), "USD")

            # --------------------------------------------------------------------- currency
            check(page, "won is shown without decimals",
                  "SHIFT.money(3250728.4, 'KRW')", "\u20a93,250,728")
            check(page, "yen is shown without decimals",
                  "SHIFT.money(1234.6, 'JPY')", "\u00a51,235")
            check(page, "dollars keep the cents",
                  "SHIFT.money(5025.284, 'USD')", "$5,025.28")
            check(page, "pounds use their own symbol",
                  "SHIFT.money(900, 'GBP')", "\u00a3900.00")

            # ----------------------------------------------------------------------- shares
            check(page, "the shares of a non-empty week add up to 100",
                  "(() => { const r = SHIFT.compute(%s); return Math.round(r.components.reduce((a, c) => a + c.share, 0)); })()" % json.dumps(NIGHT), 100)
            check(page, "each component carries its own colour",
                  field(NIGHT, "r.components.every(c => typeof c.color === 'string' && c.color[0] === '#')"), True)
            check(page, "components keep the order a payslip uses",
                  field(NIGHT, "r.components.map(c => c.key).join(',')"),
                  "base,overtime,night,holiday,breaks,weeklyHoliday")

            # ------------------------------------------------------------------------ Korea
            check(page, "the Korea preset alone gives the worked example net",
                  "(() => { const p = SHIFT.PRESETS.kr.values; const r = SHIFT.compute(Object.assign({}, p)); return Math.round(r.netMonthly); })()",
                  3250728)
            check(page, "the Korea preset sets the 52-hour cap",
                  "SHIFT.PRESETS.kr.values.weeklyCap", 52)
            check(page, "the Korea preset is in won",
                  "SHIFT.PRESETS.kr.values.currency", "KRW")
            check(page, "the US preset pays no night premium",
                  "SHIFT.PRESETS.us.values.nightPremium", 0)
            check(page, "the US preset pays no holiday premium",
                  "SHIFT.PRESETS.us.values.holidayMultiplier", 1)
            check(page, "all four presets exist",
                  "Object.keys(SHIFT.PRESETS).sort().join(',')", "global,kr,uk,us")

            # -------------------------------------------------------------------- text export
            check(page, "the copied text names the tool and the address",
                  "(() => { const t = SHIFT.toText(SHIFT.compute(%s)); return t.indexOf('SHIFT PAY') === 0 && t.indexOf('shift-pay-calculator') !== -1; })()" % json.dumps(PLAIN), True)
            check(page, "the copied text carries every paid line",
                  "(() => { const t = SHIFT.toText(SHIFT.compute(%s)); return ['Regular hours','Overtime','Night premium'].every(s => t.indexOf(s) !== -1); })()" % json.dumps(NIGHT), True)
            check(page, "and the paid break line when there is one",
                  "(() => { const t = SHIFT.toText(SHIFT.compute(%s)); return t.indexOf('Paid breaks') !== -1; })()" % json.dumps(PLAIN), True)
            check(page, "the copied text carries the net figure",
                  "(() => { const t = SHIFT.toText(SHIFT.compute(%s)); return t.indexOf('Net per month') !== -1 && t.indexOf('$4,333.33') !== -1; })()" % json.dumps(PLAIN), True)

            # ---------------------------------------------------------------------- hygiene
            core = open(CORE, encoding="utf-8").read()
            ok(("fetch(" not in core) and ("XMLHttpRequest" not in core), "the engine makes no network call")
            ok(("localStorage" not in core) and ("sessionStorage" not in core), "the engine touches no storage")
            check(page, "two runs with the same input agree exactly",
                  "(() => { const a = SHIFT.compute(%s); const b = SHIFT.compute(%s); return JSON.stringify(a) === JSON.stringify(b); })()" % (json.dumps(PLAIN), json.dumps(PLAIN)), True)

            browser.close()
    finally:
        shutdown()

    total = passed + len(failures)
    if failures:
        print("FAILED %d of %d" % (len(failures), total))
        for name, expected, got in failures:
            print("  - %s\n      expected: %r\n      got:      %r" % (name, expected, got))
        return 1
    print("PASS %d/%d assertions" % (passed, total))
    return 0


if __name__ == "__main__":
    sys.exit(main())
