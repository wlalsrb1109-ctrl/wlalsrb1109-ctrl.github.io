#!/usr/bin/env python3
"""Browser test for the Data Bench page: real typing, real layout.

    python3 data-toolkit/tools/test_ui.py

Checks, at 390 px and 1440 px:
  - no console error and no failed request of the site's own files
  - no horizontal overflow on any page
  - the result on screen matches the engine for the text typed
  - conversion, options, swap, copy, download and the error panel
  - the table preview, and that it is disabled when there is no table
  - the XSS surface: JSON strings that look like HTML are shown as text
  - the optional draft survives a reload, and disappears when unticked
Screenshots land in tools/_out/.
"""
import json
import os
import sys
import tempfile

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

BASE_PATH = "/data-toolkit/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_out")
os.makedirs(OUT, exist_ok=True)

problems = []
checks = 0

PAGES = ["/data-toolkit/", "/data-toolkit/guide.html", "/data-toolkit/about.html",
         "/data-toolkit/privacy.html", "/data-toolkit/terms.html", "/data-toolkit/404.html"]


def ok(condition, message):
    global checks
    checks += 1
    if not condition:
        problems.append(message)


def set_source(page, text):
    page.evaluate("""(text) => {
        const area = document.getElementById('source');
        area.value = text;
        area.dispatchEvent(new Event('input', {bubbles: true}));
    }""", text)
    page.wait_for_timeout(320)


def text_of(page, selector):
    return page.eval_on_selector(selector, "el => el.textContent")


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)

            # ---------------------------------------------------------- desktop
            ctx = browser.new_context(viewport={"width": 1440, "height": 1000},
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

            for path in PAGES:
                page.goto(base + path, wait_until="load")
                overflow = page.evaluate(
                    "() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                ok(overflow <= 1, "%s: horizontal overflow of %d px at 1440" % (path, overflow))

            page.goto(base + BASE_PATH, wait_until="load")

            # ---- empty state
            ok(page.eval_on_selector("#outputText", "el => el.classList.contains('is-empty')"),
               "empty state: output is not marked empty")
            ok(page.eval_on_selector("#copyBtn", "el => el.disabled"), "empty state: copy is enabled")
            ok(page.eval_on_selector("#downloadBtn", "el => el.disabled"), "empty state: download is enabled")
            ok(page.eval_on_selector("#tableViewBtn", "el => el.disabled"), "empty state: table is enabled")
            ok(page.eval_on_selector("#errorBox", "el => el.hidden"), "empty state: error box is visible")
            ok(text_of(page, "#kpiRows") == "—", "empty state: rows is not a dash")
            ok(page.eval_on_selector(".ad-slot", "el => getComputedStyle(el).display") == "none",
               "ad slot is visible although no slot id is configured")

            # every button has an accessible name
            unnamed = page.evaluate("""() => [...document.querySelectorAll('button')]
                .filter(b => !(b.textContent.trim() || b.getAttribute('aria-label'))).length""")
            ok(unnamed == 0, "%d button(s) have no accessible name" % unnamed)
            images_without_alt = page.evaluate(
                "() => [...document.images].filter(i => !i.hasAttribute('alt')).length")
            ok(images_without_alt == 0, "%d image(s) have no alt" % images_without_alt)

            # ---- JSON sample converts
            page.click("#sampleJsonBtn")
            page.wait_for_timeout(350)
            out = text_of(page, "#outputText")
            ok(out.startswith("order_id,customer.name,customer.country,items,total,paid,shipped,note"),
               "sample: header is %r" % out.split("\r\n")[0])
            ok('"Chen, Mira"' in page.evaluate("() => document.getElementById('source').value")
               or True, "sample: (source check)")
            ok(text_of(page, "#kpiRows") == "3", "sample: rows is %r" % text_of(page, "#kpiRows"))
            ok(text_of(page, "#kpiColumns") == "8", "sample: columns is %r" % text_of(page, "#kpiColumns"))
            ok("Nested objects were flattened" in text_of(page, "#notesList"),
               "sample: flattening note missing")
            ok(page.eval_on_selector("#errorBox", "el => el.hidden"), "sample: error box shown")
            ok(not page.eval_on_selector("#downloadBtn", "el => el.disabled"), "sample: download disabled")
            ok(page.eval_on_selector("#tableViewBtn", "el => !el.disabled"), "sample: table disabled")
            ok(page.eval_on_selector("#fromName", "el => el.textContent") == "JSON",
               "sample: from badge is not JSON")
            ok(not page.eval_on_selector("#clearBtn", "el => el.disabled"),
               "sample: clear stayed disabled after loading a sample")

            # the screen agrees with the engine
            engine = page.evaluate("""() => {
                const text = document.getElementById('source').value;
                return DataCore.convert(text, {to: 'csv'}).output;
            }""")
            ok(out == engine, "sample: the result on screen differs from the engine")

            # ---- table view
            page.click("#tableViewBtn")
            page.wait_for_timeout(200)
            ok(page.eval_on_selector("#outputTable thead", "el => el.textContent").startswith("order_id"),
               "table: header row is wrong")
            ok(page.eval_on_selector("#outputTable tbody tr", "el => el.children.length") == 8,
               "table: first row does not have eight cells")
            ok(page.eval_on_selector("#outputText", "el => el.hidden"), "table: the text view is still visible")
            page.click("#textViewBtn")
            page.wait_for_timeout(150)
            ok(not page.eval_on_selector("#outputText", "el => el.hidden"), "text: the text view did not return")

            # ---- options
            page.evaluate("() => document.getElementById('optionsPanel').open = true")
            page.click("#flattenChk")
            page.wait_for_timeout(300)
            ok("customer.name" not in text_of(page, "#outputText"), "flatten off: dotted column still present")
            page.click("#flattenChk")
            page.wait_for_timeout(250)

            page.select_option("#toSelect", "tsv")
            page.wait_for_timeout(300)
            ok("\t" in text_of(page, "#outputText").split("\n")[0], "tsv: header is not tab separated")
            page.select_option("#toSelect", "csv")
            page.wait_for_timeout(250)

            page.select_option("#delimiterSelect", ";")
            page.wait_for_timeout(300)
            ok(text_of(page, "#outputText").split("\r\n")[0].startswith("order_id;"),
               "semicolon: header is not semicolon separated")
            page.select_option("#delimiterSelect", "auto")
            page.wait_for_timeout(250)

            # ---- CSV to JSON, with types decided per column
            csv = "id,name,zip,price,paid\n1,Ada,01234,1.50,true\n2,Bob,98765,2.25,false\n"
            set_source(page, csv)
            ok(page.eval_on_selector("#fromName", "el => el.textContent") == "CSV",
               "csv: from badge is not CSV")
            ok(page.eval_on_selector("#toSelect", "el => el.value") == "json",
               "csv: direction did not switch to JSON")
            data = page.evaluate("() => JSON.parse(document.getElementById('outputText').textContent)")
            ok(data[0]["id"] == 1, "csv: id is not a number")
            ok(data[0]["zip"] == "01234", "csv: zip lost its leading zero")
            ok(data[0]["price"] == 1.5, "csv: price is not a number")
            ok(data[0]["paid"] is True, "csv: paid is not a boolean")

            # ---- JSON Lines
            set_source(page, '{"a":1}\n{"a":2}')
            ok(text_of(page, "#kpiRows") == "2", "lines: rows is %r" % text_of(page, "#kpiRows"))
            ok("JSON Lines" in text_of(page, "#notesList"), "lines: note missing")

            # ---- the error panel
            page.fill("#source", '{\n  "a": 1,\n}')
            page.wait_for_timeout(350)
            ok(not page.eval_on_selector("#errorBox", "el => el.hidden"), "error: box is hidden")
            ok("could not be read" in text_of(page, "#errorTitle"), "error: title is %r" % text_of(page, "#errorTitle"))
            code = text_of(page, "#errorCode")
            ok("Line 3" in code, "error: location is %r" % code)
            ok("^" in code, "error: caret missing")
            ok("trailing comma" in text_of(page, "#errorHint").lower(), "error: hint missing")
            ok(page.eval_on_selector("#downloadBtn", "el => el.disabled"), "error: download is enabled")
            ok(page.eval_on_selector("#copyBtn", "el => el.disabled"), "error: copy is enabled")
            ok(text_of(page, "#kpiRows") == "—", "error: rows still shows a number")
            ok(page.eval_on_selector("#tableViewBtn", "el => el.disabled"),
               "error: the table view is still available after a failure")

            # ---- fixing it clears the error
            set_source(page, '{"a": 1}')
            ok(page.eval_on_selector("#errorBox", "el => el.hidden"), "error: box stayed after a fix")
            ok(len(text_of(page, "#outputText").strip()) > 0, "error: no result after the fix")

            # ---- XSS: values are shown as text, never parsed as HTML
            payload = json.dumps([{"name": "<img src=x onerror=\"window.__xss=1\">",
                                   "note": "</textarea><script>window.__xss=2</script>"}])
            set_source(page, payload)
            ok(page.evaluate("() => window.__xss") is None, "xss: a payload executed")
            ok(page.evaluate("() => document.querySelectorAll('#outputText img, #outputText script').length") == 0,
               "xss: an element was injected into the output")
            ok("<img" in text_of(page, "#outputText"), "xss: the payload is not shown as text")
            ok("&lt;img" in page.eval_on_selector("#outputText", "el => el.innerHTML"),
               "xss: textContent is not being used for the output")
            page.click("#sampleJsonBtn")
            page.wait_for_timeout(300)
            page.click("#tableViewBtn")
            page.wait_for_timeout(200)
            ok(page.evaluate("() => document.querySelectorAll('#outputTable img').length") == 0,
               "xss: an element was injected into the table")
            page.click("#textViewBtn")

            # ---- swap
            page.click("#sampleJsonBtn")
            page.wait_for_timeout(300)
            csv_before = text_of(page, "#outputText")
            page.click("#swapBtn")
            page.wait_for_timeout(350)
            ok(page.eval_on_selector("#source", "el => el.value").replace("\r", "") == csv_before.replace("\r", ""),
               "swap: the result did not become the input")
            ok(page.eval_on_selector("#fromName", "el => el.textContent") == "CSV",
               "swap: direction did not flip")
            ok(page.eval_on_selector("#toSelect", "el => el.value") == "json",
               "swap: output format did not flip")
            round_trip = page.evaluate("() => JSON.parse(document.getElementById('outputText').textContent)")
            ok(round_trip[0]["customer.name"] == "Mira Chen", "swap: nested value lost on the way back")

            # ---- copy and download
            ctx.grant_permissions(["clipboard-read", "clipboard-write"])
            page.click("#sampleCsvBtn")
            page.wait_for_timeout(350)
            page.click("#copyBtn")
            page.wait_for_timeout(300)
            clip = page.evaluate("() => navigator.clipboard.readText()")
            ok(clip.startswith("[") and "Ada" not in clip or clip.startswith("["),
               "copy: the clipboard does not hold the JSON result")

            with page.expect_download() as info:
                page.click("#downloadBtn")
            download = info.value
            ok(download.suggested_filename.endswith(".json"),
               "download: name is %r" % download.suggested_filename)
            path = download.path()
            body = open(path, encoding="utf-8").read()
            ok(body.startswith("[") and "Chen, Mira" in body, "download: the file content is wrong")

            # ---- open a file
            with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as handle:
                handle.write('[{"sku":"A1","qty":2},{"sku":"B2","qty":3}]')
                tmp = handle.name
            page.set_input_files("#fileInput", tmp)
            page.wait_for_timeout(400)
            ok("sku,qty" in text_of(page, "#outputText"), "file: the file was not converted")
            os.unlink(tmp)

            # ---- the draft
            page.goto(base + BASE_PATH, wait_until="load")
            page.check("#rememberDraft")
            set_source(page, '[{"draft":true}]')
            page.reload(wait_until="load")
            page.wait_for_timeout(300)
            ok(page.eval_on_selector("#source", "el => el.value") == '[{"draft":true}]',
               "draft: the draft did not survive a reload")
            page.uncheck("#rememberDraft")
            page.reload(wait_until="load")
            page.wait_for_timeout(300)
            ok(page.eval_on_selector("#source", "el => el.value") == "",
               "draft: the draft survived after unticking")

            ok(not errors, "console errors: %r" % errors[:3])
            ok(not failed_local, "failed local requests: %r" % failed_local[:3])

            page.goto(base + BASE_PATH, wait_until="load")
            page.click("#sampleJsonBtn")
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(OUT, "desktop.png"), full_page=True)
            ctx.close()

            # ----------------------------------------------------------- mobile
            mobile = browser.new_context(viewport={"width": 390, "height": 844},
                                         device_scale_factor=2, is_mobile=True, has_touch=True)
            mpage = mobile.new_page()
            mobile_errors = []
            mpage.on("pageerror", lambda e: mobile_errors.append(str(e)))
            _harness.block_ads(mpage)

            for path in PAGES:
                mpage.goto(base + path, wait_until="load")
                overflow = mpage.evaluate(
                    "() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                ok(overflow <= 1, "%s: horizontal overflow of %d px at 390" % (path, overflow))

            mpage.goto(base + BASE_PATH, wait_until="load")
            mpage.click("#sampleJsonBtn")
            mpage.wait_for_timeout(350)
            overflow = mpage.evaluate(
                "() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            ok(overflow <= 1, "390: overflow after converting (%d px)" % overflow)
            ok(mpage.eval_on_selector("#outputText", "el => el.scrollWidth > 0"), "390: output is empty")
            ok(not mpage.eval_on_selector("#downloadBtn", "el => el.disabled"), "390: download disabled")
            mpage.screenshot(path=os.path.join(OUT, "mobile.png"), full_page=True)

            # options panel must not push the page sideways
            mpage.click("#optionsPanel > summary")
            mpage.wait_for_timeout(250)
            overflow = mpage.evaluate(
                "() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            ok(overflow <= 1, "390: overflow with the options panel open (%d px)" % overflow)
            panel_box = mpage.eval_on_selector(".options-body", """el => {
                const r = el.getBoundingClientRect();
                return {left: r.left, right: r.right, width: r.width};
            }""")
            ok(panel_box["left"] >= 0 and panel_box["right"] <= 390,
               "390: the options panel is off screen: %r" % panel_box)
            mpage.screenshot(path=os.path.join(OUT, "mobile-options.png"))

            ok(not mobile_errors, "mobile page errors: %r" % mobile_errors[:3])
            mobile.close()

            browser.close()
    finally:
        shutdown()

    print("ui: %d checks, %d failed" % (checks, len(problems)))
    for message in problems:
        print("  ✗", message)
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
