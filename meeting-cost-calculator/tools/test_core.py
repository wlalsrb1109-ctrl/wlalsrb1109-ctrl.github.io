#!/usr/bin/env python3
"""Unit tests for meeting-core.js, run in a real browser engine.

    python3 meeting-cost-calculator/tools/test_core.py

Each case is (name, javascript expression, expected), so a failure names the rule
that broke rather than a line number. Money is compared after rounding to two
places, because a float difference of 1e-12 is not a cost anyone can spend.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = os.path.join(HERE, "assets", "js", "meeting-core.js")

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
    return "MEETING.compute(%s)" % json.dumps(obj)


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
            page.goto(base + "/meeting-cost-calculator/about.html", wait_until="load")
            page.add_script_tag(path=CORE)
            assert page.evaluate("typeof window.MEETING") == "object", "MEETING did not load"

            AGENDA = [
                {"title": "Numbers", "minutes": 15},
                {"title": "Blockers", "minutes": 15},
                {"title": "Decisions", "minutes": 20},
                {"title": "Actions and owners", "minutes": 10},
            ]

            REVIEW = {
                "currency": "USD", "title": "Weekly team review",
                "attendees": 8, "rate": 62, "overhead": 1.35,
                "plannedMinutes": 60, "recurrence": "weekly",
                "agenda": AGENDA, "elapsed": 0, "marks": []
            }

            # ------------------------------------------------------------- the cost of a room
            check(page, "8 people at 62 with a 1.35 overhead load to 83.70 an hour",
                  num(field(REVIEW, "r.loadedRate")), 83.70)
            check(page, "the room costs 669.60 an hour",
                  num(field(REVIEW, "r.burnMinute * 60")), 669.60)
            check(page, "which is 11.16 a minute",
                  num(field(REVIEW, "r.burnMinute")), 11.16)
            check(page, "a booked hour costs 669.60",
                  num(field(REVIEW, "r.plannedTotal")), 669.60)
            check(page, "nothing has been spent before Start",
                  num(field(REVIEW, "r.cost")), 0)
            check(page, "an overhead of 1 leaves salary alone",
                  num(field(dict(REVIEW, overhead=1, attendees=1, rate=60), "r.burnMinute")), 1)
            check(page, "ten people cost ten times one",
                  num(field(dict(REVIEW, attendees=10, rate=60, overhead=1), "r.burnMinute")), 10)

            # -------------------------------------------------------------------- elapsed time
            TEN = dict(REVIEW, elapsed=600)
            check(page, "ten minutes at 11.16 is 111.60",
                  num(field(TEN, "r.cost")), 111.60)
            check(page, "with 50 minutes left on the booking",
                  num(field(TEN, "r.remainingSeconds")), 3000)
            check(page, "and no overrun",
                  num(field(TEN, "r.overrunSeconds")), 0)
            check(page, "person-hours are people x hours",
                  num(field(TEN, "r.personHours")), 1.33)
            check(page, "the clock is an mm:ss string",
                  field(TEN, "MEETING.clock(r.elapsed)"), "10:00")

            OVER = dict(REVIEW, elapsed=4200)
            check(page, "ten minutes past the booking is a 600-second overrun",
                  num(field(OVER, "r.overrunSeconds")), 600)
            check(page, "and costs another 111.60",
                  num(field(OVER, "r.overrunCost")), 111.60)
            check(page, "the overrun warning says how far past",
                  field(OVER, "r.warnings.some(w => w.text.indexOf('Past the booked end') === 0)"), True)
            check(page, "an on-time meeting has no overrun warning",
                  field(TEN, "r.warnings.some(w => w.text.indexOf('Past the booked end') === 0)"), False)

            # ---------------------------------------------------------------------- recurrence
            check(page, "weekly is 52 a year",
                  "MEETING.RECURRENCE.weekly.perYear", 52)
            check(page, "every working day is 250",
                  "MEETING.RECURRENCE.daily.perYear", 250)
            check(page, "every two weeks is 26",
                  "MEETING.RECURRENCE.biweekly.perYear", 26)
            check(page, "monthly is 12",
                  "MEETING.RECURRENCE.monthly.perYear", 12)
            check(page, "a one-off happens once",
                  "MEETING.RECURRENCE.once.perYear", 1)
            check(page, "a weekly hour costs 34,819.20 a year before it starts",
                  num(field(REVIEW, "r.yearlyCost")), 34819.20)
            check(page, "a one-off hour costs itself",
                  num(field(dict(REVIEW, recurrence="once"), "r.yearlyCost")), 669.60)
            check(page, "the yearly figure at ten minutes uses the ten minutes",
                  num(field(TEN, "r.yearlyCost")), 5803.20)
            check(page, "but four seconds is too little to extrapolate from",
                  num(field(dict(REVIEW, elapsed=4), "r.yearlyCost")), 34819.20)
            check(page, "and the yearly basis says which it used",
                  field(dict(REVIEW, elapsed=4), "r.yearlyBasis"), "planned")
            check(page, "a minute of running is enough",
                  field(dict(REVIEW, elapsed=60), "r.yearlyBasis"), "actual")
            check(page, "person-hours for the year follow the same basis",
                  num(field(TEN, "r.yearlyPersonHours")), 69.33)

            # -------------------------------------------------------------------- the agenda plan
            check(page, "the plan puts four boxes in order",
                  field(REVIEW, "r.agenda.rows.map(x => x.startSec).join(',')"), "0,900,1800,3000")
            check(page, "the boxes end at the booked length",
                  field(REVIEW, "r.agenda.rows[3].endSec"), 3600)
            check(page, "the first box costs 15 minutes of the room",
                  num(field(REVIEW, "r.agenda.rows[0].plannedCost")), 167.40)
            check(page, "the shares add up to 100%",
                  num(field(REVIEW, "r.agenda.rows.reduce((a, x) => a + x.share, 0)")), 100)
            check(page, "the agenda fills the booking",
                  num(field(REVIEW, "r.agenda.deltaMinutes")), 0)
            SHORT = dict(REVIEW, agenda=[{"title": "One thing", "minutes": 30}], plannedMinutes=60)
            check(page, "an agenda shorter than the booking is reported",
                  field(SHORT, "r.warnings.some(w => w.text.indexOf('unallocated') !== -1)"), True)
            LONG = dict(REVIEW, agenda=[{"title": "Too much", "minutes": 90}])
            check(page, "an agenda longer than the booking is reported",
                  field(LONG, "r.warnings.some(w => w.text.indexOf('nowhere to go') !== -1)"), True)

            # ------------------------------------------------------------------------ the marks
            MARKED = dict(REVIEW, elapsed=3000, marks=[1500])
            check(page, "the open box is the first one not closed",
                  field(MARKED, "r.agenda.activeIndex"), 1)
            check(page, "the box being worked in is item 2 of 4",
                  field(MARKED, "r.agenda.activeNumber"), 2)
            check(page, "the closed box took 25 minutes",
                  num(field(MARKED, "r.agenda.rows[0].actualMinutes")), 25)
            check(page, "ten minutes over its 15-minute box",
                  num(field(MARKED, "r.agenda.rows[0].deltaSeconds")), 600)
            check(page, "the open box has absorbed the rest of the clock",
                  num(field(MARKED, "r.agenda.rows[1].actualMinutes")), 25)
            check(page, "nothing is measured before the clock starts",
                  field(REVIEW, "r.agenda.rows.every(x => x.actualSeconds === null)"), True)
            check(page, "and the first box is still the one being worked in",
                  field(REVIEW, "r.agenda.activeNumber"), 1)
            check(page, "boxes nobody reached have no actual time",
                  field(MARKED, "r.agenda.rows[2].actualSeconds"), None)
            check(page, "actual minutes always add up to the clock",
                  num(field(MARKED, "r.agenda.rows.reduce((a, x) => a + (x.actualSeconds || 0), 0)")), 3000)
            check(page, "closing an item late is a schedule lag",
                  num(field(MARKED, "r.agenda.lagSeconds")), 600)
            check(page, "closing an item early is a negative lag",
                  num(field(dict(REVIEW, elapsed=800, marks=[600]), "r.agenda.lagSeconds")), -300)
            check(page, "the lag warning names the item",
                  field(MARKED, "r.warnings.some(w => w.text.indexOf('schedule') !== -1 || w.text.indexOf('starts late') !== -1)"), True)
            check(page, "with nothing closed there is no lag",
                  num(field(REVIEW, "r.agenda.lagSeconds")), 0)
            check(page, "closing every box leaves the last one active",
                  field(dict(REVIEW, elapsed=4000, marks=[900, 1800, 3000, 3600]), "r.agenda.activeIndex"), 3)
            check(page, "and four closed items",
                  field(dict(REVIEW, elapsed=4000, marks=[900, 1800, 3000, 3600]), "r.agenda.closed"), 4)
            check(page, "the cost per item is its actual seconds",
                  num(field(MARKED, "r.agenda.rows[0].actualCost")), 279)

            # ------------------------------------------------------------------- normalisation
            check(page, "a missing rate falls back to the default",
                  num(field({"rate": None}, "r.input.rate")), 62)
            check(page, "a pasted 'abc' is not NaN",
                  field({"rate": "abc"}, "isFinite(r.input.rate)"), True)
            check(page, "text with a currency symbol still parses",
                  num(field({"rate": "$95.50"}, "r.input.rate")), 95.5)
            check(page, "zero attendees becomes one",
                  field({"attendees": 0}, "r.input.attendees"), 1)
            check(page, "negative hours do not produce negative money",
                  field({"rate": -50, "attendees": -3}, "r.cost >= 0 && r.plannedTotal >= 0"), True)
            check(page, "the clock stops at twelve hours",
                  field({"elapsed": 999999}, "r.elapsed"), 43200)
            check(page, "an overhead below 1 is raised to 1",
                  num(field({"overhead": 0.5}, "r.input.overhead")), 1)
            check(page, "an overhead above 3 is capped",
                  num(field({"overhead": 9}, "r.input.overhead")), 3)
            check(page, "an absurd rate is capped",
                  num(field({"rate": 1e9}, "r.input.rate")), 1000000)
            check(page, "a won rate above the dollar range is not capped",
                  num(field({"currency": "KRW", "rate": 150000}, "r.input.rate")), 150000)
            check(page, "a zero-length booking becomes a minute",
                  num(field({"plannedMinutes": 0}, "r.input.plannedMinutes")), 1)
            check(page, "an unknown currency falls back to USD",
                  field({"currency": "XYZ"}, "r.currency"), "USD")
            check(page, "an unknown recurrence falls back to the default",
                  field({"recurrence": "hourly"}, "r.recurrence.perYear"), 52)
            check(page, "an empty agenda still has one box",
                  field({"agenda": []}, "r.agenda.rows.length"), 1)
            check(page, "a thirteen-item agenda is cut to twelve",
                  field({"agenda": [{"title": "x", "minutes": 1}] * 20}, "r.agenda.rows.length"), 12)
            check(page, "a mark after the clock is discarded",
                  field({"elapsed": 600, "marks": [900]}, "r.input.marks.length"), 0)
            check(page, "marks that go backwards are discarded",
                  field({"elapsed": 3000, "marks": [900, 600]}, "r.input.marks.length"), 1)

            # ------------------------------------------------------------------------- warnings
            check(page, "an idle page says to press Start",
                  field(REVIEW, "r.warnings.some(w => w.text.indexOf('Press Start') !== -1)"), True)
            check(page, "a running page does not",
                  field(dict(REVIEW, elapsed=60), "r.warnings.some(w => w.text.indexOf('Press Start') !== -1)"), False)
            check(page, "a day-rate-sized hourly rate is flagged",
                  field({"rate": 5000}, "r.warnings.some(w => w.text.indexOf('day rate') !== -1)"), True)

            # ------------------------------------------------------------------------- currency
            check(page, "dollars keep their cents",
                  "MEETING.money(1234.567, 'USD')", "$1,234.57")
            check(page, "won has no minor unit",
                  "MEETING.money(1234.56, 'KRW')", "\u20a91,235")
            check(page, "yen has no minor unit",
                  "MEETING.money(999.9, 'JPY')", "\u00a51,000")
            check(page, "an unknown currency formats as dollars",
                  "MEETING.money(5, 'XYZ')", "$5.00")
            check(page, "a Korean meeting is priced in won",
                  field({"currency": "KRW", "attendees": 6, "rate": 38000, "overhead": 1.3, "plannedMinutes": 30},
                        "MEETING.money(r.plannedTotal, r.currency)"), "\u20a9148,200")

            # ---------------------------------------------------------------------- formatting
            check(page, "0 seconds is 00:00",
                  "MEETING.clock(0)", "00:00")
            check(page, "65 seconds is 01:05",
                  "MEETING.clock(65)", "01:05")
            check(page, "an hour keeps its hours",
                  "MEETING.clock(3600)", "1:00:00")
            check(page, "an hour and a second",
                  "MEETING.clock(3661)", "1:01:01")
            check(page, "a length in words",
                  "MEETING.duration(3900)", "1 h 05 min")
            check(page, "a whole hour in words",
                  "MEETING.duration(3600)", "1 h")
            check(page, "minutes only",
                  "MEETING.duration(900)", "15 min")
            check(page, "a signed duration shows the sign",
                  "MEETING.signedDuration(600)", "+10 min")
            check(page, "a negative signed duration uses a minus",
                  "MEETING.signedDuration(-300)", "\u22125 min")
            check(page, "zero is on plan",
                  "MEETING.signedDuration(0)", "on plan")
            check(page, "a percentage drops the trailing .0",
                  "MEETING.pct(100)", "100%")

            # --------------------------------------------------------------------- text export
            MINUTES = dict(REVIEW, elapsed=2400, marks=[900],
                           decisions="Ship the pricing page on the 18th",
                           actions="Jiwoo \u2014 draft the copy by Tuesday")
            text_probe = "(() => { const t = MEETING.toText(MEETING.compute(%s), {date: '2026-12-10'}); return t; })()" % json.dumps(MINUTES)
            check(page, "the minutes name the meeting", text_probe + ".split('\\n')[0]",
                  "MEETING MINUTES \u2014 Weekly team review")
            check(page, "the minutes are dated", text_probe + ".indexOf('2026-12-10') !== -1", True)
            check(page, "the minutes state the loaded rate",
                  text_probe + ".indexOf('$83.70/h') !== -1", True)
            check(page, "the minutes state the spend", text_probe + ".indexOf('$446.40 spent') !== -1", True)
            check(page, "the minutes carry the yearly figure",
                  text_probe + ".indexOf('a year') !== -1", True)
            check(page, "the minutes list every agenda item",
                  "(() => { const t = %s; return ['Numbers','Blockers','Decisions','Actions and owners'].every(s => t.indexOf(s) !== -1); })()" % text_probe, True)
            check(page, "the minutes carry the decision",
                  text_probe + ".indexOf('Ship the pricing page') !== -1", True)
            check(page, "the minutes carry the action",
                  text_probe + ".indexOf('draft the copy by Tuesday') !== -1", True)
            check(page, "the minutes say when there is nothing",
                  "(() => { const t = MEETING.toText(MEETING.compute(%s)); return t.indexOf('(none recorded)') !== -1; })()" % json.dumps(REVIEW), True)
            check(page, "the minutes point at the tool",
                  text_probe + ".indexOf('meeting-cost-calculator') !== -1", True)
            check(page, "the text never says NaN",
                  text_probe + ".indexOf('NaN') === -1", True)
            check(page, "the text never says undefined",
                  text_probe + ".indexOf('undefined') === -1", True)
            check(page, "an untitled meeting still has a heading",
                  "MEETING.toText(MEETING.compute({title: '   '})).split('\\n')[0]",
                  "MEETING MINUTES \u2014 Untitled meeting")

            # ------------------------------------------------------------------------ hygiene
            core = open(CORE, encoding="utf-8").read()
            ok(("fetch(" not in core) and ("XMLHttpRequest" not in core), "the engine makes no network call")
            ok(("localStorage" not in core) and ("sessionStorage" not in core), "the engine touches no storage")
            ok("document." not in core, "the engine touches no DOM")
            ok("new Date" not in core.replace("new Date().toISOString().slice(0, 10)", ""),
               "the engine keeps no clock of its own")
            check(page, "two runs with the same input agree exactly",
                  "(() => { const a = MEETING.compute(%s); const b = MEETING.compute(%s); return JSON.stringify(a) === JSON.stringify(b); })()" % (json.dumps(MINUTES), json.dumps(MINUTES)), True)
            check(page, "no field of a normal result is NaN",
                  "(() => { const r = %s; const nums = [r.cost, r.burnMinute, r.plannedTotal, r.yearlyCost, r.personHours, r.agenda.lagSeconds].concat(r.agenda.rows.map(x => x.plannedCost)); return nums.every(n => isFinite(n)); })()" % R(MARKED), True)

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
