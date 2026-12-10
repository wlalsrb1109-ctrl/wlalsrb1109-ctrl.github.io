#!/usr/bin/env python3
"""Browser test for Meeting Meter: real clicks, real clock, real print styles.

    python3 meeting-cost-calculator/tools/test_ui.py

Checks, at 390 px and 1440 px:
  - no console error and no failed request of the site's own files
  - no horizontal overflow on any page
  - the meter is filled in on load and no figure is NaN
  - Start, Pause and the wall clock: the cost climbs, then stops
  - Next item and Undo move the agenda
  - an overrun past the booked end changes the badge, the rail and the warnings
  - the presets, the recurrence chips and the currency
  - the agenda editor: add, edit, remove
  - the arithmetic in the page: four people, $100, an hour, thirty minutes = $200
  - the copy button, the .md download and the print stylesheet
  - the draft survives a reload, and a preset replaces it
  - the keyboard: Space and N
  - markup in the meeting title never becomes HTML

Screenshots land in tools/_out/.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

BASE_PATH = "/meeting-cost-calculator/"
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


def advance(page, seconds):
    page.evaluate("(s) => MEETING_APP.advance(s)", seconds)
    page.wait_for_timeout(120)


def run_width(browser, base, width):
    context = browser.new_context(viewport={"width": width, "height": 900},
                                  permissions=["clipboard-read", "clipboard-write"],
                                  accept_downloads=True)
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

    # ------------------------------------------------------------------- on load
    ok(page.inner_text("#meterCost").strip() == "$0.00", "the meter does not start at zero: %r" % page.inner_text("#meterCost"))
    ok(page.inner_text("#meterClock").strip() == "00:00", "the clock does not start at 00:00")
    ok(page.inner_text("#meterState").strip().lower() == "ready", "the badge does not say Ready on load")
    ok("NaN" not in page.inner_text(".result-col"), "the result column shows NaN on load")
    ok("34,819.20" in page.inner_text("#yearlyLine"), "the default weekly meeting has no yearly figure: %r" % page.inner_text("#yearlyLine"))
    ok("$11.16" in page.inner_text("#burnRate"), "the per-minute figure is wrong: %r" % page.inner_text("#burnRate"))
    ok(page.eval_on_selector_all("#agendaBody tr", "els => els.length") == 5, "expected four items plus a total row")
    ok(page.eval_on_selector_all("#rail .rail-seg", "els => els.length") == 4, "the rail does not have one segment per item")
    ok("Fills the booked" in page.inner_text("#agendaDelta"), "the agenda does not report filling the booking")
    ok(page.inner_text("#railScaleEnd").strip() == "60:00", "the rail scale does not read the booked length")

    # ------------------------------------------------------------ clock behaviour
    page.click("#startBtn")
    page.wait_for_timeout(1350)
    ok(page.inner_text("#meterState").strip().lower() == "running", "Start does not put the meter in Running")
    ok(page.inner_text("#meterClock").strip() != "00:00", "the clock did not advance after Start")
    ok(page.evaluate("() => MEETING_APP.getResult().cost") > 0, "the cost did not climb while running")

    page.click("#startBtn")
    page.wait_for_timeout(120)
    paused_at = page.evaluate("() => MEETING_APP.getState().elapsed")
    page.wait_for_timeout(700)
    ok(page.evaluate("() => MEETING_APP.getState().elapsed") == paused_at, "the clock kept running after Pause")
    ok(page.inner_text("#meterState").strip().lower() == "paused", "the badge does not say Paused")

    # ---------------------------------------------------------- next item and undo
    page.click("#nextBtn")
    page.wait_for_timeout(150)
    ok(page.evaluate("() => MEETING_APP.getState().marks.length") == 1, "Next item did not close an item")
    ok("item 2 of 4" in page.inner_text(".now-card"), "the now card did not move to item 2: %r" % page.inner_text(".now-card"))
    page.click("#undoBtn")
    page.wait_for_timeout(150)
    ok(page.evaluate("() => MEETING_APP.getState().marks.length") == 0, "Undo did not reopen the item")

    # --------------------------------------------------------------- the arithmetic
    page.click("#resetTimerBtn")
    page.wait_for_timeout(150)
    page.fill("#attendees", "4")
    page.fill("#rate", "100")
    page.fill("#overhead", "1")
    page.fill("#plannedMinutes", "60")
    page.wait_for_timeout(150)
    ok(page.inner_text("#burnRate").strip().startswith("$6.67"), "four people at $100 is not $6.67 a minute: %r" % page.inner_text("#burnRate"))
    advance(page, 1800)
    ok(page.inner_text("#meterCost").strip() == "$200.00", "thirty minutes of that room is not $200.00: %r" % page.inner_text("#meterCost"))

    # --------------------------------------------------------------------- overrun
    advance(page, 2400)   # 70 minutes in total
    ok(page.inner_text("#meterState").strip().lower() == "over", "past the booked end the badge does not say Over")
    ok(page.inner_text("#overrunValue").strip() != "none", "an overrun shows no overrun figure")
    ok("Past the booked end" in page.inner_text("#warnList"), "no warning names the overrun")
    ok(page.eval_on_selector_all("#rail .rail-over", "els => els.length") == 1, "the rail does not draw the overrun")

    page.click("#resetTimerBtn")
    page.wait_for_timeout(150)
    ok(page.inner_text("#meterClock").strip() == "00:00", "Reset did not clear the clock")
    ok(page.inner_text("#meterCost").strip() == "$0.00", "Reset left money on the meter")

    # --------------------------------------------------------------------- presets
    page.click('#presetChips .chip[data-preset="client"]')
    page.wait_for_timeout(250)
    ok(page.input_value("#attendees") == "3", "the client preset did not set three people")
    ok(page.input_value("#rate") == "95", "the client preset did not set its rate")
    ok(page.input_value("#plannedMinutes") == "45", "the client preset did not set 45 minutes")
    ok(page.input_value("#title") == "Client call", "the client preset did not name the meeting")
    ok(page.eval_on_selector_all("#agendaRows .agenda-row", "els => els.length") == 4, "the client preset did not load four items")
    ok("45 min in 4 items" in page.inner_text("#agendaTotal"), "the client agenda total is wrong: %r" % page.inner_text("#agendaTotal"))
    ok(page.get_attribute('#presetChips .chip[data-preset="client"]', "aria-pressed") == "true", "the client chip is not marked pressed")

    page.click('#recChips .chip[data-rec="once"]')
    page.wait_for_timeout(150)
    ok("one-off" in page.inner_text("#yearlyLine").lower(), "a one-off meeting still shows a yearly figure")

    page.select_option("#currency", "KRW")
    page.wait_for_timeout(200)
    ok("\u20a9" in page.inner_text("#meterCost"), "switching to won did not change the currency symbol")
    ok("." not in page.inner_text("#meterCost").replace("\u20a9", ""), "won is printed with decimals: %r" % page.inner_text("#meterCost"))
    page.select_option("#currency", "USD")
    page.wait_for_timeout(150)

    # ---------------------------------------------------------------- agenda editor
    page.click("#addItemBtn")
    page.wait_for_timeout(150)
    ok(page.eval_on_selector_all("#agendaRows .agenda-row", "els => els.length") == 5, "Add item did not add a row")
    page.fill("#agendaRows .agenda-row:last-child .agenda-min", "20")
    page.wait_for_timeout(200)
    ok("65 min" in page.inner_text("#agendaTotal"), "editing an item's minutes did not change the agenda total: %r" % page.inner_text("#agendaTotal"))
    page.click("#agendaRows .agenda-row:last-child .agenda-del")
    page.wait_for_timeout(150)
    ok(page.eval_on_selector_all("#agendaRows .agenda-row", "els => els.length") == 4, "Remove did not remove the row")

    # ----------------------------------------------------------------------- copy
    page.click("#copyBtn")
    page.wait_for_timeout(400)
    text = page.evaluate("() => navigator.clipboard.readText()")
    ok(text.startswith("MEETING MINUTES"),
       "the copied minutes do not start with the heading: %r" % text[:40])
    ok("Client call" in text, "the copied minutes do not name the meeting")
    ok("AGENDA" in text and "DECISIONS" in text, "the copied minutes are missing their sections")

    # ------------------------------------------------------------------- download
    with page.expect_download() as download_info:
        page.click("#downloadBtn")
    download = download_info.value
    ok(download.suggested_filename.endswith(".md"), "the downloaded file is not a .md: %s" % download.suggested_filename)
    ok("client-call" in download.suggested_filename, "the downloaded file is not named after the meeting: %s" % download.suggested_filename)
    body = open(download.path(), encoding="utf-8").read()
    ok(body.startswith("MEETING MINUTES"), "the downloaded file does not start with the heading")
    ok("Client call" in body, "the downloaded file does not name the meeting")

    # ---------------------------------------------------------------------- print
    page.fill("#decisions", "Ship the pricing page on the 18th")
    page.fill("#actions", "Jiwoo - draft the copy by Tuesday")
    page.wait_for_timeout(200)
    page.evaluate("() => { window.__printed = 0; window.print = () => { window.__printed++; }; }")
    page.click("#printBtn")
    page.wait_for_timeout(150)
    ok(page.evaluate("() => window.__printed") == 1, "the print button did not call print()")
    page.emulate_media(media="print")
    page.wait_for_timeout(200)
    ok(page.is_visible("#meterCost"), "the meter disappears in print")
    ok(page.is_hidden(".editor-stack"), "the form is printed as well as the minutes")
    ok(page.is_visible("#printMinutes"), "the printed page has no minutes block")
    ok("Ship the pricing page" in page.inner_text("#printDecisions"), "the printed decisions are missing")
    ok("draft the copy" in page.inner_text("#printActions"), "the printed actions are missing")
    page.emulate_media(media="screen")

    # ---------------------------------------------------------------------- draft
    page.fill("#title", "Quarterly pricing review")
    page.wait_for_timeout(400)
    page.reload(wait_until="load")
    page.wait_for_timeout(400)
    ok(page.input_value("#title") == "Quarterly pricing review", "the draft did not survive a reload: %r" % page.input_value("#title"))
    ok("Ship the pricing page" in page.input_value("#decisions"), "the decisions did not survive a reload")
    ok(page.inner_text("#meterClock").strip() == "00:00", "a reload restored a running clock")
    page.click('#presetChips .chip[data-preset="review"]')
    page.wait_for_timeout(200)
    ok(page.input_value("#title") == "Weekly team review", "a preset did not replace the draft")

    # ------------------------------------------------------------------- keyboard
    page.evaluate("() => document.activeElement && document.activeElement.blur()")
    page.keyboard.press("Space")
    page.wait_for_timeout(200)
    ok(page.evaluate("() => MEETING_APP.isRunning()"), "Space did not start the clock")
    page.keyboard.press("Space")
    page.wait_for_timeout(200)
    ok(not page.evaluate("() => MEETING_APP.isRunning()"), "Space did not pause the clock")
    advance(page, 300)
    page.keyboard.press("n")
    page.wait_for_timeout(200)
    ok(page.evaluate("() => MEETING_APP.getState().marks.length") == 1, "N did not close an item")

    # ------------------------------------------------------------- markup safety
    page.fill("#title", '<img src=x onerror="window.__xss=1">')
    page.wait_for_timeout(250)
    ok(page.evaluate("() => window.__xss === undefined"), "markup in the meeting title executed")
    ok(page.eval_on_selector_all("#meterCost img, .now-card img, #agendaBody img", "e => e.length") == 0,
       "the result rendered markup as HTML")
    ok(page.eval_on_selector_all(".result-col img", "e => e.length") == 0, "an image element appeared in the result column")

    # ---------------------------------------------------------------- site links
    hrefs = page.eval_on_selector_all("footer a", "els => els.map(a => a.getAttribute('href'))")
    for needed in ["about.html", "privacy.html", "terms.html",
                   "https://wlalsrb1109-ctrl.github.io/", "https://wlalsrb1109-ctrl.github.io/contact.html"]:
        ok(needed in hrefs, "the footer is missing %s" % needed)
    kits = page.eval_on_selector_all("a[data-kit-link]", "els => els.map(a => a.href)")
    ok(len(kits) >= 2, "the kit links are missing")
    ok(all(k.startswith("https://wlalsrb.gumroad.com/") for k in kits), "a kit link is not a Gumroad URL: %s" % kits)
    sisters = page.eval_on_selector_all(".kit-card-sm", "els => els.map(a => a.getAttribute('href'))")
    ok(any("/shift-pay-calculator/" in (s or "") for s in sisters), "no cross link to Shift Pay")
    ok(any("/freelance-invoice-kit/" in (s or "") for s in sisters), "no cross link to the rate calculator")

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
