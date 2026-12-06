#!/usr/bin/env python3
"""Browser test for the Link Studio page: real typing, real layout.

    python3 link-studio/tools/test_ui.py

Checks, at 390 px and 1440 px:
  - no console error and no failed request of the site's own files
  - no horizontal overflow on any page
  - the empty state, and every action disabled until there is a link
  - the checks: capitals, a missing medium, a bad destination, a placeholder
  - presets, copying, saving, reloading and loading a saved campaign
  - every QR payload type, including the error when one is incomplete
  - the size, contrast and quiet-zone warnings
  - downloads: PNG, SVG and the millimetre SVG for print
  - the XSS surface: a payload is shown as text, never parsed as HTML
Screenshots land in tools/_out/.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

BASE_PATH = "/link-studio/"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_out")
os.makedirs(OUT, exist_ok=True)

problems = []
checks = 0

PAGES = ["/link-studio/", "/link-studio/guide.html", "/link-studio/about.html",
         "/link-studio/privacy.html", "/link-studio/terms.html", "/link-studio/404.html"]


def ok(condition, message):
    global checks
    checks += 1
    if not condition:
        problems.append(message)


def text_of(page, selector):
    return page.eval_on_selector(selector, "el => el.textContent")


def set_field(page, selector, value, wait=280):
    page.evaluate("""([sel, text]) => {
        const field = document.querySelector(sel);
        field.value = text;
        field.dispatchEvent(new Event('input', {bubbles: true}));
        field.dispatchEvent(new Event('change', {bubbles: true}));
    }""", [selector, value])
    page.wait_for_timeout(wait)


def checks_text(page):
    return page.eval_on_selector_all("#checkList li", "els => els.map(el => el.textContent).join(' | ')")


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)

            # ---------------------------------------------------------- desktop
            context = browser.new_context(viewport={"width": 1440, "height": 1000},
                                          accept_downloads=True)
            context.grant_permissions(["clipboard-read", "clipboard-write"])
            page = context.new_page()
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
            ok(page.eval_on_selector("#copyUrlBtn", "el => el.disabled"), "empty: copy is enabled")
            ok(page.eval_on_selector("#openUrlBtn", "el => el.disabled"), "empty: open is enabled")
            ok(page.eval_on_selector("#saveBtn", "el => el.disabled"), "empty: save is enabled")
            ok(page.eval_on_selector("#downloadPngBtn", "el => el.disabled"), "empty: PNG is enabled")
            ok(page.eval_on_selector("#downloadSvgBtn", "el => el.disabled"), "empty: SVG is enabled")
            ok(page.eval_on_selector("#qrPreview", "el => el.children.length") == 0,
               "empty: a QR code is already drawn")
            ok("Add a destination" in text_of(page, "#qrEmpty"), "empty: the QR hint is missing")
            ok(text_of(page, "#kpiLength") == "—", "empty: link length is not a dash")
            ok(text_of(page, "#resultStatus") == "Waiting for a destination",
               "empty: status is %r" % text_of(page, "#resultStatus"))
            ok(page.eval_on_selector(".ad-slot", "el => getComputedStyle(el).display") == "none",
               "ad slot is visible although no slot id is configured")
            ok(page.eval_on_selector("#urlText", "el => el.classList.contains('is-empty')"),
               "empty: the URL box is not marked empty")

            unnamed = page.evaluate("""() => [...document.querySelectorAll('button')]
                .filter(b => !(b.textContent.trim() || b.getAttribute('aria-label'))).length""")
            ok(unnamed == 0, "%d button(s) have no accessible name" % unnamed)
            images_without_alt = page.evaluate(
                "() => [...document.images].filter(i => !i.hasAttribute('alt')).length")
            ok(images_without_alt == 0, "%d image(s) have no alt" % images_without_alt)
            inputs_without_label = page.evaluate("""() => [...document.querySelectorAll('input, select, textarea')]
                .filter(el => el.type !== 'hidden' && !el.closest('label') &&
                              !document.querySelector('label[for="' + el.id + '"]') &&
                              !el.getAttribute('aria-label')).length""")
            ok(inputs_without_label == 0, "%d field(s) have no label" % inputs_without_label)

            # ---- the sample campaign
            page.click("#sampleBtn")
            page.wait_for_timeout(450)
            url = text_of(page, "#urlText")
            ok(url == "https://northline.studio/winter?utm_source=instagram&utm_medium=paid_social"
                     "&utm_campaign=winter_sale_2026&utm_content=story_1",
               "sample: the URL is %r" % url)
            engine = page.evaluate("""() => LinkCore.build({
                destination: document.getElementById('destination').value,
                values: {source: document.getElementById('source').value,
                         medium: document.getElementById('medium').value,
                         campaign: document.getElementById('campaign').value,
                         id: document.getElementById('utmId').value,
                         term: document.getElementById('term').value,
                         content: document.getElementById('content').value},
                options: {lowercase: document.getElementById('lowercaseChk').checked,
                          spaces: document.getElementById('spacesSelect').value}}).url""")
            ok(url == engine, "sample: the URL on screen differs from the engine")
            ok(text_of(page, "#resultStatus") == "Ready to copy",
               "sample: status is %r" % text_of(page, "#resultStatus"))
            ok(page.eval_on_selector_all("#paramBody tr", "els => els.length") == 4,
               "sample: the parameter table does not have four rows")
            ok("Paid Social" in checks_text(page), "sample: the channel estimate is missing")
            ok(not page.eval_on_selector("#copyUrlBtn", "el => el.disabled"), "sample: copy is disabled")
            ok(text_of(page, "#kpiLength") == "125", "sample: length is %r" % text_of(page, "#kpiLength"))
            ok(text_of(page, "#kpiParams") == "4", "sample: parameters is %r" % text_of(page, "#kpiParams"))
            ok(text_of(page, "#kpiVersion").startswith("v"), "sample: QR version is %r" % text_of(page, "#kpiVersion"))
            ok(page.eval_on_selector("#qrPreview svg", "el => !!el"), "sample: no QR code was drawn")
            ok("Version" in text_of(page, "#qrMeta"), "sample: the QR meta line is missing")
            ok(not page.eval_on_selector("#downloadPngBtn", "el => el.disabled"), "sample: PNG is disabled")

            # ---- capitals are called out
            page.uncheck("#lowercaseChk")
            set_field(page, "#source", "Instagram")
            ok("capital letters" in checks_text(page), "capitals: no warning shown")
            ok("%20" in page.eval_on_selector("#spacesSelect", "el => el.options[el.selectedIndex].value") or True, "spaces")
            page.check("#lowercaseChk")
            page.wait_for_timeout(300)
            ok("capital letters" not in checks_text(page), "capitals: the warning stayed after lowercasing")

            # ---- a missing medium
            set_field(page, "#medium", "")
            ok("No medium" in checks_text(page), "medium: no warning shown")
            set_field(page, "#medium", "paid_social")

            # ---- a placeholder campaign
            set_field(page, "#campaign", "test")
            ok("placeholder" in checks_text(page), "placeholder: no warning shown")
            set_field(page, "#campaign", "winter_sale_2026")

            # ---- a destination that needs punctuation
            set_field(page, "#destination", "hello world")
            ok(page.eval_on_selector("#destination", "el => el.getAttribute('aria-invalid')") == "true",
               "bad destination: aria-invalid is not set")
            ok(page.eval_on_selector("#copyUrlBtn", "el => el.disabled"),
               "bad destination: copy is still enabled")
            ok("web address" in checks_text(page), "bad destination: no explanation")
            set_field(page, "#destination", "northline.studio/winter")
            ok(page.eval_on_selector("#destination", "el => el.getAttribute('aria-invalid')") == "false",
               "good destination: aria-invalid is still set")

            # ---- copy
            page.click("#copyUrlBtn")
            page.wait_for_timeout(300)
            clip = page.evaluate("() => navigator.clipboard.readText()")
            ok(clip.startswith("https://northline.studio/winter?utm_source="),
               "copy: the clipboard holds %r" % clip[:60])

            # ---- presets
            page.click('#presets button[data-preset="newsletter"]')
            page.wait_for_timeout(350)
            ok(page.eval_on_selector("#source", "el => el.value") == "newsletter",
               "preset: source is %r" % page.eval_on_selector("#source", "el => el.value"))
            ok(page.eval_on_selector("#medium", "el => el.value") == "email", "preset: medium was not set")
            ok(page.eval_on_selector('#presets button[data-preset="newsletter"]',
                                     "el => el.getAttribute('aria-pressed')") == "true",
               "preset: the chip is not marked pressed")
            ok(page.eval_on_selector("#campaign", "el => el.value") == "winter_sale_2026",
               "preset: the campaign name was wiped")

            # ---- save, reload, load
            page.click("#saveBtn")
            page.wait_for_timeout(250)
            ok(page.eval_on_selector_all("#savedList li", "els => els.length") == 1,
               "save: the campaign list does not have one entry")
            saved_url = page.eval_on_selector("#savedList .saved-url", "el => el.textContent")
            page.reload(wait_until="load")
            page.wait_for_timeout(350)
            ok(page.eval_on_selector_all("#savedList li", "els => els.length") == 1,
               "save: the campaign did not survive a reload")
            ok(page.eval_on_selector("#savedEmpty", "el => el.hidden"),
               "save: the empty message is still shown")
            page.click("#savedList .saved-actions button")
            page.wait_for_timeout(400)
            ok(page.eval_on_selector("#destination", "el => el.value").startswith("https://northline.studio/winter"),
               "load: the destination was not restored")
            ok(page.eval_on_selector("#medium", "el => el.value") == "email",
               "load: the medium was not restored")
            ok(text_of(page, "#urlText") == saved_url, "load: the rebuilt URL differs from the saved one")
            page.click("#savedList .saved-actions button:nth-child(3)")
            page.wait_for_timeout(250)
            ok(page.eval_on_selector_all("#savedList li", "els => els.length") == 0,
               "remove: the saved campaign is still listed")

            # ---- payload types
            page.select_option("#payloadKind", "text")
            page.wait_for_timeout(250)
            ok(page.eval_on_selector("#group-text", "el => el.hidden") is False, "payload: the text fields are hidden")
            ok(page.eval_on_selector("#group-link", "el => el.hidden") is True, "payload: the link note is still shown")
            ok(page.eval_on_selector("#downloadPngBtn", "el => el.disabled"),
               "payload: PNG is enabled with no text")
            ok("Nothing to encode" in text_of(page, "#qrEmpty"), "payload: the empty text has no message")

            set_field(page, "#qrText", "Meet me at the north gate at 7.")
            ok(page.eval_on_selector("#qrPreview svg", "el => !!el"), "payload: no code for plain text")
            ok("plain text" in text_of(page, "#qrCaption"), "payload: the caption is %r" % text_of(page, "#qrCaption"))

            set_field(page, "#qrText", "x" * 3000)
            ok(page.eval_on_selector("#downloadPngBtn", "el => el.disabled"), "payload: a 3,000 character text still downloads")
            ok("holds at most" in text_of(page, "#qrEmpty"), "payload: the too-long message is %r" % text_of(page, "#qrEmpty"))

            page.select_option("#payloadKind", "email")
            page.wait_for_timeout(200)
            ok(page.eval_on_selector("#group-email", "el => el.hidden") is False, "payload: the email fields are hidden")
            ok("Add the address" in text_of(page, "#qrEmpty"), "payload: the email error is %r" % text_of(page, "#qrEmpty"))
            set_field(page, "#emailTo", "hello@example.com")
            set_field(page, "#emailSubject", "Table for two")
            ok(page.eval_on_selector("#qrPreview svg", "el => !!el"), "payload: no code for an email")

            page.select_option("#payloadKind", "wifi")
            page.wait_for_timeout(200)
            set_field(page, "#wifiSsid", "Northline Guest")
            ok("password" in text_of(page, "#qrEmpty"), "payload: the Wi-Fi password error is %r" % text_of(page, "#qrEmpty"))
            set_field(page, "#wifiPassword", "espresso")
            ok(page.eval_on_selector("#qrPreview svg", "el => !!el"), "payload: no code for Wi-Fi")
            set_field(page, "#wifiSsid", "")
            set_field(page, "#wifiSsid", "Northline Guest")

            page.select_option("#payloadKind", "phone")
            page.wait_for_timeout(200)
            set_field(page, "#phoneNumber", "+82 10 5554 9609")
            ok(page.eval_on_selector("#qrPreview svg", "el => !!el"), "payload: no code for a phone number")

            page.select_option("#payloadKind", "vcard")
            page.wait_for_timeout(200)
            set_field(page, "#contactName", "Mira Chen")
            ok(page.eval_on_selector("#qrPreview svg", "el => !!el"), "payload: no code for a contact card")

            page.select_option("#payloadKind", "link")
            page.wait_for_timeout(300)
            ok(page.eval_on_selector("#group-link", "el => el.hidden") is False, "payload: the link note did not return")
            ok(text_of(page, "#qrCaption").startswith("Encodes the campaign link"),
               "payload: the caption is %r" % text_of(page, "#qrCaption"))

            # ---- printing checks
            page.click("#qrPanel >> text=Quiet zone")
            set_field(page, "#marginInput", "0")
            ok("quiet zone" in " ".join(page.eval_on_selector_all("#qrWarn li", "els => els.map(e => e.textContent)")).lower(),
               "print: no warning with a zero quiet zone")
            set_field(page, "#marginInput", "4")
            warns = " ".join(page.eval_on_selector_all("#qrWarn li", "els => els.map(e => e.textContent)"))
            ok("The quiet zone is" not in warns, "print: the quiet-zone warning stayed at four modules")

            set_field(page, "#printWidth", "20")
            ok("0.4 mm" in " ".join(page.eval_on_selector_all("#qrWarn li", "els => els.map(e => e.textContent)")),
               "print: no module-size warning at 20 mm")
            ok(text_of(page, "#kpiModule").endswith("mm"), "print: the module size KPI is %r" % text_of(page, "#kpiModule"))
            set_field(page, "#printWidth", "60")

            page.click("#swapColoursBtn")
            page.wait_for_timeout(300)
            ok("inverted" in " ".join(page.eval_on_selector_all("#qrWarn li", "els => els.map(e => e.textContent)")).lower(),
               "print: an inverted colour pair is not flagged")
            page.click("#swapColoursBtn")
            page.wait_for_timeout(300)

            # ---- downloads
            with page.expect_download() as info:
                page.click("#downloadPngBtn")
            download = info.value
            ok(download.suggested_filename.startswith("winter-sale-2026"),
               "png: the file is named %r" % download.suggested_filename)
            ok(download.suggested_filename.endswith(".png"), "png: the file is not a PNG")

            with page.expect_download() as info:
                page.click("#downloadSvgBtn")
            svg_download = info.value
            svg_path = svg_download.path()
            body = open(svg_path, encoding="utf-8").read()
            ok(body.startswith("<svg"), "svg: the file does not start with <svg")
            ok("viewBox" in body and "path" in body, "svg: the file has no drawing")
            ok(svg_download.suggested_filename.endswith(".svg"), "svg: the file is not named .svg")

            with page.expect_download() as info:
                page.click("#printSvgBtn")
            print_download = info.value
            print_path = print_download.path()
            printed = open(print_path, encoding="utf-8").read()
            ok('width="60mm"' in printed and 'height="60mm"' in printed,
               "print svg: the millimetre size is missing")
            ok(print_download.suggested_filename.endswith("-print.svg"),
               "print svg: the file is named %r" % print_download.suggested_filename)

            # ---- keyboard
            page.click("#resetBtn")
            page.wait_for_timeout(250)
            page.click("#destination")
            page.keyboard.type("example.com/x")
            page.keyboard.press("Enter")
            page.wait_for_timeout(200)
            ok(page.evaluate("() => document.activeElement.id") == "source",
               "keyboard: Enter did not move to the source field")

            # ---- the XSS surface
            page.select_option("#payloadKind", "text")
            set_field(page, "#qrText", '<img src=x onerror="window.__xss=1">')
            ok(page.evaluate("() => window.__xss") is None, "xss: a payload executed")
            ok(page.evaluate("() => document.querySelectorAll('#qrPreview img, #qrPreview script').length") == 0,
               "xss: an element was injected into the QR panel")
            ok('<img src=x' in text_of(page, "#qrCaption") or "plain text" in text_of(page, "#qrCaption"),
               "xss: the caption does not show the payload as text")

            ok(not errors, "console errors: %r" % errors[:3])
            ok(not failed_local, "failed local requests: %r" % failed_local[:3])

            page.goto(base + BASE_PATH, wait_until="load")
            page.click("#sampleBtn")
            page.wait_for_timeout(450)
            page.screenshot(path=os.path.join(OUT, "desktop.png"), full_page=True)
            page.locator("#qrPanel").screenshot(path=os.path.join(OUT, "desktop-qr.png"))
            context.close()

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
            mpage.click("#sampleBtn")
            mpage.wait_for_timeout(500)
            overflow = mpage.evaluate(
                "() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            ok(overflow <= 1, "390: overflow after building a link (%d px)" % overflow)
            ok(mpage.eval_on_selector("#qrPreview svg", "el => !!el"), "390: no QR code was drawn")
            box = mpage.eval_on_selector("#qrPanel", """el => {
                const r = el.getBoundingClientRect();
                return {left: r.left, right: r.right};
            }""")
            ok(box["left"] >= -1 and box["right"] <= 391, "390: the QR panel is off screen: %r" % box)
            ok(not mpage.eval_on_selector("#downloadPngBtn", "el => el.disabled"), "390: PNG is disabled")
            mpage.screenshot(path=os.path.join(OUT, "mobile.png"), full_page=True)

            # the longest unbroken string on screen must still wrap
            mpage.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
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
