#!/usr/bin/env python3
"""Browser test for the Text Studio page: real typing, real layout.

    python3 word-counter/tools/test_ui.py

Checks, at 390 px and 1440 px:
  - no console error and no failed request of the site's own files
  - no horizontal overflow on any page
  - the numbers on screen match the engine for the text typed
  - the sample, the job-ad comparison, the frequency toggle, clear and download
  - the XSS surface: text that looks like HTML is shown as text
  - the optional draft survives a reload, and disappears when unticked
Screenshots land in tools/_out/.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

BASE_PATH = "/word-counter/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_out")
os.makedirs(OUT, exist_ok=True)

problems = []
checks = 0


def ok(condition, message):
    global checks
    checks += 1
    if not condition:
        problems.append(message)


SCRIPT = """(() => {
  const t = document.getElementById('text');
  t.value = %s;
  t.dispatchEvent(new Event('input', {bubbles: true}));
})()"""


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)

            # ---------------------------------------------------------- desktop
            ctx = browser.new_context(viewport={"width": 1440, "height": 950},
                                      accept_downloads=True)
            page = ctx.new_page()
            errors = []
            failed_local = []
            page.on("console", lambda m: errors.append(m.text)
                    if m.type == "error" and "Failed to load resource" not in m.text else None)
            page.on("pageerror", lambda e: errors.append("pageerror: %s" % e))
            page.on("requestfailed", lambda r: failed_local.append(r.url)
                    if r.url.startswith(base) else None)
            _harness.block_ads(page)

            resp = page.goto(base + BASE_PATH, wait_until="load")
            ok(resp.status == 200, "index did not return 200 (%s)" % resp.status)
            page.wait_for_timeout(400)

            ok(page.inner_text("#kpiWords") == "0", "empty page should show 0 words")
            ok(page.locator("#limitList .limit-row").count() == 14,
               "expected 14 limit rows, found %d" % page.locator("#limitList .limit-row").count())

            text = ("A good quote names the deliverables, the price and the date. "
                    "It says what is not included.  It avoids very long sentences that try to "
                    "cover every eventuality and end up covering none of them at all, which is "
                    "the usual reason a project drifts.\n\n"
                    "The statement of work is the second page. It is short on purpose.")
            page.fill("#text", text)
            page.wait_for_timeout(350)

            expected_words = page.evaluate("t => TextCore.countWords(t)", text)
            shown = page.inner_text("#kpiWords").replace(",", "")
            ok(shown == str(expected_words), "word count on screen %r != engine %r" % (shown, expected_words))

            expected_chars = page.evaluate("t => TextCore.countCharacters(t)", text)
            shown_chars = page.inner_text("#kpiChars").replace(",", "")
            ok(shown_chars == str(expected_chars), "character count on screen %r != engine %r" % (shown_chars, expected_chars))

            ok(page.inner_text("#cSentences") != "0", "sentences not painted")
            ok(page.inner_text("#cReadTime") != "—", "reading time not painted")
            ok(page.locator("#freqList .freq-row").count() > 5, "frequency list too short")
            ok(page.locator("#issueList .issue-row").count() >= 1, "expected at least one issue")
            ok(page.inner_text("#readScore") != "—", "readability score missing for English text")

            # a limit that is over: 400 characters of 'a'
            page.evaluate("""() => {
              const t = document.getElementById('text');
              t.value = 'a '.repeat(200).trim();
              t.dispatchEvent(new Event('input', {bubbles: true}));
            }""")
            page.wait_for_timeout(300)
            ok(page.locator("#limitList .limit-row.is-over").count() >= 1, "no row marked over the limit")

            # sample button
            page.click("#sampleBtn")
            page.wait_for_timeout(350)
            sample_words = int(page.inner_text("#kpiWords").replace(",", ""))
            ok(sample_words > 80, "sample text should be more than 80 words, got %d" % sample_words)
            ok(len(page.input_value("#text")) > 400, "sample did not fill the textarea")

            # frequency toggle
            before = page.locator("#freqList .freq-row").first.inner_text()
            page.check("#freqCommon")
            page.wait_for_timeout(200)
            after = page.locator("#freqList .freq-row").first.inner_text()
            ok(before != after, "including common words did not change the list")

            # job ad comparison (well over 15 words)
            job = ("We are hiring an operations coordinator. You will own the delivery schedule, "
                   "coordinate with suppliers, keep the operations dashboard current and report "
                   "weekly on delivery performance. Experience with Excel is required. "
                   "Experience with supplier negotiation is a plus.")
            page.fill("#text", "I coordinate delivery schedules with suppliers and keep a dashboard "
                               "current. I report weekly on performance and negotiate supplier terms.")
            page.fill("#jobText", job)
            page.wait_for_timeout(350)
            score = page.inner_text("#matchScore")
            ok(score.endswith("%"), "match score not painted (%r)" % score)
            ok(page.locator("#matchChips .kw").count() >= 5, "keyword chips missing")
            ok(page.inner_text("#matchWeighted") != "—", "weighted match missing")

            # help disclosure
            page.click("#matchHelpBtn")
            ok(page.locator("#matchHelp").is_visible(), "match help did not open")
            ok(page.get_attribute("#matchHelpBtn", "aria-expanded") == "true", "aria-expanded not set")

            # XSS: markup typed in must stay text
            page.evaluate("""() => {
              const t = document.getElementById('text');
              t.value = '<img src=x onerror="window.__xss=1"> and <b>bold</b> text';
              t.dispatchEvent(new Event('input', {bubbles: true}));
            }""")
            page.wait_for_timeout(300)
            ok(page.evaluate("window.__xss === undefined"), "typed markup executed as HTML")
            ok(page.locator("#issueList img").count() == 0, "an img element was created from text")

            # download
            page.fill("#text", "Download me as a text file.")
            page.wait_for_timeout(250)
            with page.expect_download() as dl:
                page.click("#downloadBtn")
            download = dl.value
            path = download.path()
            with open(path, encoding="utf-8") as f:
                body = f.read()
            ok(body == "Download me as a text file.", "downloaded file content differs")
            ok(download.suggested_filename.endswith(".txt"), "download is not a .txt file")

            # clear with confirmation
            page.on("dialog", lambda d: d.accept())
            page.click("#clearBtn")
            page.wait_for_timeout(250)
            ok(page.input_value("#text") == "", "clear did not empty the textarea")
            ok(page.inner_text("#kpiWords") == "0", "counts did not reset after clear")

            # draft persistence
            page.check("#rememberDraft")
            page.fill("#text", "A draft that should survive a reload.")
            page.wait_for_timeout(300)
            page.reload(wait_until="load")
            page.wait_for_timeout(400)
            ok(page.input_value("#text") == "A draft that should survive a reload.",
               "the saved draft was not restored")
            page.uncheck("#rememberDraft")
            page.reload(wait_until="load")
            page.wait_for_timeout(400)
            ok(page.input_value("#text") == "", "unticking the draft box did not delete the draft")

            # desktop screenshot
            page.fill("#text", text)
            page.fill("#jobText", job)
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(OUT, "index-1440.png"), full_page=True)

            ok(not failed_local, "local requests failed: %s" % failed_local[:3])
            ok(not errors, "console errors: %s" % errors[:4])
            ctx.close()

            # ----------------------------------------------------------- mobile
            mctx = browser.new_context(viewport={"width": 390, "height": 844},
                                       device_scale_factor=2, is_mobile=True, has_touch=True)
            mpage = mctx.new_page()
            merrors = []
            mfailed = []
            mpage.on("console", lambda m: merrors.append(m.text)
                     if m.type == "error" and "Failed to load resource" not in m.text else None)
            mpage.on("pageerror", lambda e: merrors.append("pageerror: %s" % e))
            mpage.on("requestfailed", lambda r: mfailed.append(r.url)
                     if r.url.startswith(base) else None)
            _harness.block_ads(mpage)

            pages = ["", "guide.html", "about.html", "privacy.html", "terms.html", "404.html"]
            for slug in pages:
                mpage.goto(base + BASE_PATH + slug, wait_until="load")
                mpage.wait_for_timeout(250)
                overflow = mpage.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                ok(overflow <= 1, "%s overflows horizontally by %spx at 390px" % (slug or "index", overflow))
                ok(mpage.evaluate("() => document.querySelectorAll('main h1').length") == 1,
                   "%s should have exactly one h1" % (slug or "index"))

            mpage.goto(base + BASE_PATH, wait_until="load")
            mpage.wait_for_timeout(300)
            mpage.fill("#text", text)
            mpage.wait_for_timeout(350)
            mpage.screenshot(path=os.path.join(OUT, "index-390.png"), full_page=True)

            # the four numbers sit two per row on a phone
            widths = mpage.evaluate("""() => {
              const cells = [...document.querySelectorAll('.kpi-cell')].map(c => c.getBoundingClientRect().width);
              return cells;
            }""")
            ok(len(widths) == 4 and abs(widths[0] - widths[1]) < 2 and widths[0] < 195,
               "KPI cells are not two per row on mobile: %s" % widths)
            ok(not mfailed, "mobile local requests failed: %s" % mfailed[:3])
            ok(not merrors, "mobile console errors: %s" % merrors[:4])
            mctx.close()

            browser.close()
    finally:
        shutdown()

    print("ui: %d checks, %d failed" % (checks, len(problems)))
    for p_ in problems:
        print("  ✗", p_)
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
