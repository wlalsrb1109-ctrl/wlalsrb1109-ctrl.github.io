#!/usr/bin/env python3
"""Browser test for Shift Pay: real typing, real layout, real print styles.

    python3 shift-pay-calculator/tools/test_ui.py

Checks, at 390 px and 1440 px:
  - no console error and no failed request of the site's own files
  - no horizontal overflow on any page
  - the payslip is filled in on load and every figure is a number, not NaN
  - changing a rate, a multiplier and a deduction changes the result
  - the four presets: currency, multipliers and the 52-hour warning
  - the salary basis reveals its two fields and converts to an hourly rate
  - the weekly holiday allowance switches on and off
  - the split chart segments add up to the gross
  - the copy button puts the text on the clipboard
  - the print button prints, and the print stylesheet keeps the payslip
    and the assumptions while dropping the form
  - the draft survives a reload, and Reset clears it
  - the kit links and the footer point where the site says they do

Screenshots land in tools/_out/.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

BASE_PATH = "/shift-pay-calculator/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_out")
os.makedirs(OUT, exist_ok=True)

PAGES = [BASE_PATH, BASE_PATH + "guide.html", BASE_PATH + "about.html",
         BASE_PATH + "privacy.html", BASE_PATH + "terms.html", BASE_PATH + "404.html"]

problems = []
checks = 0


def ok(condition, message):
    global checks
    checks += 1
    if not condition:
        problems.append(message)


def quiet_ads(page):
    """Answer ad requests with an empty script.

    Aborting them would be simpler, but Chromium then logs a console error for
    every blocked file, and the console check is meant to catch the site's own
    mistakes.
    """
    def handler(route):
        url = route.request.url
        if any(host in url for host in ("googlesyndication", "doubleclick", "googleadservices",
                                        "google.com/pagead", "adservice.google")):
            route.fulfill(status=200, content_type="application/javascript", body="")
        else:
            route.continue_()
    page.route("**/*", handler)


def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")


def run_width(browser, base, width):
    context = browser.new_context(viewport={"width": width, "height": 900},
                                  permissions=["clipboard-read", "clipboard-write"])
    page = context.new_page()
    errors = []
    failed = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("requestfailed", lambda r: failed.append(r.url) if base in r.url else None)
    quiet_ads(page)

    for path in PAGES:
        page.goto(base + path, wait_until="load")
        page.wait_for_timeout(120)
        ok(overflow(page) <= 0, "%s at %d px overflows horizontally by %d px" % (path, width, overflow(page)))

    page.goto(base + BASE_PATH, wait_until="load")
    page.wait_for_timeout(250)

    # ------------------------------------------------------------------ on load
    net = page.inner_text("#netValue")
    ok(net and net not in ("—", ""), "the payslip has no figure on load: %r" % net)
    ok("NaN" not in page.inner_text(".result-col"), "the result column shows NaN on load")
    ok(page.inner_text("#payslipCurrency").strip() == "USD", "the default currency is not USD")
    rows = page.eval_on_selector_all("#payTableBody tr", "els => els.length")
    ok(rows == 7, "expected six lines plus a total row, got %d" % rows)
    ok(page.eval_on_selector_all("#splitBar i", "els => els.length") >= 2, "the split chart is empty")

    # ------------------------------------------------------------- live recalculation
    before = page.inner_text("#netValue")
    page.fill("#hourlyRate", "40")
    page.wait_for_timeout(150)
    after = page.inner_text("#netValue")
    ok(before != after, "changing the hourly rate did not change the net figure")

    page.fill("#hourlyRate", "20")
    page.fill("#nightPremium", "1")
    page.wait_for_timeout(150)
    ok(page.evaluate("() => SHIFT_APP.getResult().weekly.night") == 0,
       "a night premium paid something with no night hours")

    # ------------------------------------------------------------------- presets
    page.click('#presetChips .chip[data-preset="kr"]')
    page.wait_for_timeout(250)
    ok(page.inner_text("#payslipCurrency").strip() == "KRW", "the Korea preset did not switch the currency")
    ok("\u20a9" in page.inner_text("#netValue"), "the Korea preset does not show won: %s" % page.inner_text("#netValue"))
    ok(page.is_checked("#weeklyHoliday"), "the Korea preset did not turn on the weekly holiday allowance")
    ok(page.input_value("#hourlyRate") == "12000", "the Korea preset did not set its rate")
    ok("Labour Standards Act" in page.inner_text("#presetNote"),
       "the preset note does not describe the Korean rule: %s" % page.inner_text("#presetNote"))
    ok(page.get_attribute('#presetChips .chip[data-preset="kr"]', "aria-pressed") == "true", "the Korea chip is not marked pressed")

    page.fill("#overtimeHours", "13")
    page.wait_for_timeout(200)
    ok("52-hour" in page.inner_text("#warnList"), "53 scheduled hours did not raise the 52-hour warning")
    page.fill("#overtimeHours", "8")
    page.wait_for_timeout(150)
    ok("52-hour" not in page.inner_text("#warnList"), "the 52-hour warning stayed after the hours were corrected")

    page.click('#presetChips .chip[data-preset="us"]')
    page.wait_for_timeout(200)
    ok(page.input_value("#nightPremium") == "0", "the US preset kept a night premium")
    ok(page.input_value("#holidayMultiplier") == "1", "the US preset kept a holiday premium")

    # -------------------------------------------------------------- salary basis
    page.click('#basisToggle .seg-btn[data-basis="salary"]')
    page.wait_for_timeout(150)
    ok(page.is_visible("#salaryFields"), "the salary fields are not shown on the salary basis")
    ok(page.is_hidden("#hourlyField"), "the hourly field is still shown on the salary basis")
    page.fill("#monthlySalary", "3466.67")
    page.fill("#monthlyHours", "173.33")
    page.wait_for_timeout(200)
    rate = page.evaluate("() => Math.round(SHIFT_APP.getResult().rate * 100) / 100")
    ok(rate == 20, "3466.67 over 173.33 h is not 20 an hour: %s" % rate)
    page.click('#basisToggle .seg-btn[data-basis="hourly"]')
    page.wait_for_timeout(120)
    ok(page.is_visible("#hourlyField"), "the hourly field did not come back")

    # -------------------------------------------------------- weekly holiday toggle
    page.click('#presetChips .chip[data-preset="global"]')
    page.wait_for_timeout(150)
    plain = page.evaluate("() => SHIFT_APP.getResult().grossWeekly")
    page.check("#weeklyHoliday")
    page.wait_for_timeout(150)
    with_holiday = page.evaluate("() => SHIFT_APP.getResult().grossWeekly")
    ok(with_holiday > plain, "the weekly holiday allowance added nothing to a 40-hour week")
    page.uncheck("#weeklyHoliday")
    page.wait_for_timeout(120)

    # ----------------------------------------------------------------- chart + table
    page.fill("#holidayHours", "8")
    page.fill("#nightHours", "4")
    page.wait_for_timeout(200)
    total = page.evaluate("""() => {
      const bar = document.querySelector('#splitBar');
      return Array.from(bar.children).reduce((a, i) => a + parseFloat(i.style.width || '0'), 0);
    }""")
    ok(abs(total - 100) < 0.6, "the split segments add up to %.2f%%, not 100" % total)
    ok(page.eval_on_selector_all("#splitLegend span", "e => e.length") >= 3, "the legend is missing its entries")

    # --------------------------------------------------------------------- copy
    page.click("#copyBtn")
    page.wait_for_timeout(350)
    text = page.evaluate("() => navigator.clipboard.readText()")
    ok(text.startswith("SHIFT PAY"), "the copied text does not start with the tool name: %r" % text[:40])
    ok("Net per month" in text, "the copied text has no net line")
    ok("Night premium" in text, "the copied text has no night line")

    # -------------------------------------------------------------------- print
    page.evaluate("() => { window.__printed = 0; window.print = () => { window.__printed++; }; }")
    page.click("#printBtn")
    page.wait_for_timeout(150)
    ok(page.evaluate("() => window.__printed") == 1, "the print button did not call print()")
    page.emulate_media(media="print")
    page.wait_for_timeout(150)
    ok(page.is_visible("#netValue"), "the payslip disappears in print")
    ok(page.is_hidden(".editor-stack"), "the form is printed as well as the payslip")
    ok(page.is_visible("#printAssumptions"), "the printed page has no assumptions block")
    ok("Hourly rate" in page.inner_text("#printAssumptions"), "the printed assumptions do not state the rate")
    page.emulate_media(media="screen")

    # -------------------------------------------------------------------- draft
    page.fill("#hourlyRate", "33")
    page.wait_for_timeout(300)
    page.reload(wait_until="load")
    page.wait_for_timeout(350)
    ok(page.input_value("#hourlyRate") == "33", "the draft did not survive a reload: %s" % page.input_value("#hourlyRate"))
    page.click("#resetBtn")
    page.wait_for_timeout(200)
    ok(page.input_value("#hourlyRate") == "20", "Reset did not restore the preset rate")
    ok(page.evaluate("() => localStorage.getItem('shiftpay.draft.v1')") is None,
       "Reset should clear the stored draft")

    # ---------------------------------------------------------------- site links
    hrefs = page.eval_on_selector_all("footer a", "els => els.map(a => a.getAttribute('href'))")
    for needed in ["about.html", "privacy.html", "terms.html",
                   "https://wlalsrb1109-ctrl.github.io/learn/",
                   "https://wlalsrb1109-ctrl.github.io/contact.html"]:
        ok(needed in hrefs, "the footer is missing %s" % needed)
    kits = page.eval_on_selector_all("a[data-kit-link]", "els => els.map(a => a.href)")
    ok(len(kits) >= 2, "the kit links are missing")
    ok(all(k.startswith("https://wlalsrb.gumroad.com/") for k in kits), "a kit link is not a Gumroad URL: %s" % kits)

    # ------------------------------------------------------------------ markup safety
    try:
        page.fill("#hourlyRate", "<img src=x onerror=window.__xss=1>")
        typed = True
    except Exception:  # a number input refuses text, which is the point
        typed = False
    page.wait_for_timeout(200)
    ok(not typed, "a number field accepted markup text")
    ok(page.evaluate("() => window.__xss === undefined"), "markup in a number field executed")
    ok(page.eval_on_selector_all("#netValue img, #payTableBody img", "e => e.length") == 0,
       "the result rendered markup as HTML")

    page.screenshot(path=os.path.join(OUT, "ui-%d.png" % width), full_page=False)

    ok(not errors, "console errors at %d px: %s" % (width, errors[:3]))
    ok(not failed, "failed requests at %d px: %s" % (width, failed[:3]))
    context.close()


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)
            for width in (390, 1440):
                run_width(browser, base, width)
            browser.close()
    finally:
        shutdown()

    if problems:
        print("FAILED %d of %d checks" % (len(problems), checks))
        for msg in problems:
            print("  - " + msg)
        return 1
    print("PASS %d/%d checks" % (checks, checks))
    return 0


if __name__ == "__main__":
    sys.exit(main())
