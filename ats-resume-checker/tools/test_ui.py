#!/usr/bin/env python3
"""Browser test for the Resume Lens page: real typing, real layout.

    python3 ats-resume-checker/tools/test_ui.py

Checks, at 390 px and 1440 px:
  - no console error, no failed request of the site's own files
  - no horizontal overflow on any page
  - the empty state, and the disabled report buttons
  - the guard when the resume is empty or too short
  - the example: report visible, score in range, table populated
  - the keyword filters, and the missing-term copy button
  - the print and copy buttons
  - the clear button
  - a .pdf chosen in the file input is refused with a readable message
  - markup in a pasted resume is shown as text, never parsed as HTML
  - the footer carries the site links the rest of the site uses

Screenshots land in tools/_out/.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

BASE_PATH = "/ats-resume-checker/"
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


def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")


def run_width(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 900})
    errors = []
    failed = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("requestfailed", lambda r: failed.append(r.url) if base in r.url else None)

    for path in PAGES:
        page.goto(base + path, wait_until="load")
        page.wait_for_timeout(150)
        ok(overflow(page) <= 0, "%s at %d px overflows horizontally by %d px" % (path, width, overflow(page)))

    page.goto(base + BASE_PATH, wait_until="load")

    # ---------------------------------------------------------------- empty state
    ok(page.is_hidden("#report"), "the report is visible before anything is checked")
    ok(page.is_disabled("#printBtn"), "the print button is enabled before a report exists")
    ok(page.is_disabled("#copyBtn"), "the copy button is enabled before a report exists")
    ok(page.is_visible("#reportEmpty"), "the empty-state note is missing")

    # -------------------------------------------------------------- input guards
    page.click("#checkBtn")
    page.wait_for_timeout(120)
    ok("Paste your resume first" in page.inner_text("#formNote"), "an empty resume did not produce the guard message")

    page.fill("#resumeText", "Jordan Avery\nsome words")
    page.click("#checkBtn")
    page.wait_for_timeout(120)
    ok("too short" in page.inner_text("#formNote"), "a three-word resume was accepted")

    # ------------------------------------------------------------------- example
    page.click("#sampleBtn")
    page.wait_for_timeout(500)
    ok(page.is_visible("#report"), "the example did not produce a report")
    score = int(page.inner_text("#scoreValue"))
    ok(0 <= score <= 100, "the score is outside 0-100: %s" % score)
    ok(page.inner_text("#scoreBand").strip() != "", "the score band is empty")
    rows = page.eval_on_selector_all("#kwBody tr", "els => els.length")
    ok(rows >= 10, "the keyword table has only %d rows" % rows)
    ok(not page.is_disabled("#printBtn"), "print is disabled after a report")
    ok(page.inner_text("#summaryLine").strip() != "", "the summary line is empty")
    ok(page.eval_on_selector_all("#fixList li", "e => e.length") > 0, "the fix list is empty")
    ok(page.eval_on_selector_all(".check-group", "e => e.length") == 3, "expected three check groups")
    ok("ad title" in page.inner_text("#reportMeta"), "the report meta does not name the ad title")

    # ------------------------------------------------------------------- filters
    page.click('#kwFilters button[data-filter="missing"]')
    page.wait_for_timeout(120)
    missing = page.eval_on_selector_all("#kwBody tr", "els => els.length")
    page.click('#kwFilters button[data-filter="matched"]')
    page.wait_for_timeout(120)
    found = page.eval_on_selector_all("#kwBody tr", "els => els.length")
    ok(missing + found == rows, "the filters do not partition the %d terms (%d + %d)" % (rows, missing, found))
    page.click('#kwFilters button[data-filter="all"]')
    page.wait_for_timeout(100)

    # ------------------------------------------------------------ copy on a term
    page.click("#kwBody .kw-add")
    page.wait_for_timeout(150)
    ok(page.inner_text("#kwBody .kw-add") in ("Copied", "Missing"), "the missing-term button did not respond")

    # ------------------------------------------------------------------- the file
    pdf = os.path.join(OUT, "_probe.pdf")
    with open(pdf, "wb") as fh:
        fh.write(b"%PDF-1.4\n%%EOF\n")
    page.set_input_files("#resumeFile", pdf)
    page.wait_for_timeout(200)
    ok("Only .txt or .md" in page.inner_text("#formNote"), "a .pdf was not refused with a readable message")
    os.remove(pdf)

    # ------------------------------------------------------------------- clear
    page.click("#clearBtn")
    page.wait_for_timeout(150)
    ok(page.is_hidden("#report"), "clear left the report visible")
    ok(page.input_value("#resumeText") == "", "clear left the resume text")

    # -------------------------------------------------------------- markup safety
    page.fill("#resumeText", "<img src=x onerror=window.__xss=1> Jordan Avery\n" + ("word " * 60))
    page.fill("#jobText", "Requirements\n- SQL\n- <script>window.__xss2=1</script> Excel")
    page.click("#checkBtn")
    page.wait_for_timeout(300)
    ok(page.evaluate("() => window.__xss === undefined"), "markup in the resume executed")
    ok(page.evaluate("() => window.__xss2 === undefined"), "markup in the job ad executed")
    ok(page.eval_on_selector_all("#kwBody img, #kwBody script", "e => e.length") == 0, "the table rendered pasted markup as HTML")

    page.screenshot(path=os.path.join(OUT, "ui-%d.png" % width), full_page=False)

    # ---------------------------------------------------------------- site links
    page.goto(base + BASE_PATH, wait_until="load")
    hrefs = page.eval_on_selector_all("footer a", "els => els.map(a => a.getAttribute('href'))")
    for needed in ["about.html", "privacy.html", "terms.html",
                   "https://wlalsrb1109-ctrl.github.io/learn/",
                   "https://wlalsrb1109-ctrl.github.io/contact.html"]:
        ok(needed in hrefs, "the footer is missing %s" % needed)
    kit = page.eval_on_selector("a[data-kit-link]", "a => a.href")
    ok(kit.startswith("https://wlalsrb.gumroad.com/"), "the kit link is not a Gumroad URL: %s" % kit)

    ok(not errors, "console errors at %d px: %s" % (width, errors[:3]))
    ok(not failed, "failed requests at %d px: %s" % (width, failed[:3]))
    page.close()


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
