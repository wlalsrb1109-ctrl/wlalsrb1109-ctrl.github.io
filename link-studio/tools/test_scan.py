#!/usr/bin/env python3
"""Scan what the page actually produces.

    python3 link-studio/tools/test_scan.py

An encoder can be wrong in a way that still looks like a QR code, and a matrix
that matches a reference implementation can still be drawn wrong. So this test
goes the other way: it lets the page draw the code — as a downloaded PNG and as
the SVG on screen — then decodes that image with OpenCV and compares the text
with what was typed.

Needs: pip install opencv-python-headless
"""
import os
import sys

import numpy as np

try:
    import cv2
except ImportError:  # pragma: no cover - the suite is optional
    print("opencv is not installed: pip install opencv-python-headless")
    sys.exit(0)

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

BASE_PATH = "/link-studio/"
HIDE_HEADER = ".site-header { visibility: hidden !important; }"

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_out")
os.makedirs(OUT, exist_ok=True)

problems = []
checks = 0
detector = cv2.QRCodeDetector()


def decode_bytes(data):
    image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        return None
    text, points, _ = detector.detectAndDecode(image)
    return text if points is not None else None


def decode_file(path):
    image = cv2.imread(path)
    if image is None:
        return None
    text, points, _ = detector.detectAndDecode(image)
    return text if points is not None else None


def ok(condition, message):
    global checks
    checks += 1
    if not condition:
        problems.append(message)


def set_field(page, selector, value):
    page.evaluate("""([sel, text]) => {
        const field = document.querySelector(sel);
        field.value = text;
        field.dispatchEvent(new Event('input', {bubbles: true}));
        field.dispatchEvent(new Event('change', {bubbles: true}));
    }""", [selector, value])
    page.wait_for_timeout(320)


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)
            context = browser.new_context(viewport={"width": 1440, "height": 1000},
                                          accept_downloads=True)
            page = context.new_page()
            _harness.block_ads(page)
            page.goto(base + BASE_PATH, wait_until="load")

            # ---- 1. the sample campaign, downloaded as a PNG
            page.click("#sampleBtn")
            page.wait_for_timeout(500)
            url = page.inner_text("#urlText")
            with page.expect_download() as info:
                page.click("#downloadPngBtn")
            download = info.value
            ok(download.suggested_filename.endswith(".png"),
               "png: the file is not named .png (%r)" % download.suggested_filename)
            png_path = os.path.join(OUT, "scan-sample.png")
            download.save_as(png_path)
            decoded = decode_file(png_path)
            ok(decoded == url, "png: scanned %r, expected %r" % (decoded, url))

            # ---- 2. the same code as drawn on screen (inline SVG)
            # The header is sticky and would cover the top of the element.
            page.add_style_tag(content=HIDE_HEADER)
            shot = os.path.join(OUT, "scan-screen.png")
            page.locator("#qrPreview").screenshot(path=shot)
            ok(decode_file(shot) == url, "svg: the code on screen does not decode to the link")

            # ---- 3. a Wi-Fi payload goes through the same path
            page.select_option("#payloadKind", "wifi")
            page.wait_for_timeout(250)
            set_field(page, "#wifiSsid", "Northline Guest")
            set_field(page, "#wifiPassword", "espresso-2026")
            wifi = page.evaluate("""() => LinkCore.payload('wifi', {
                wifiSsid: document.getElementById('wifiSsid').value,
                wifiPassword: document.getElementById('wifiPassword').value,
                wifiSecurity: document.getElementById('wifiSecurity').value})""")["text"]
            with page.expect_download() as info:
                page.click("#downloadPngBtn")
            wifi_path = os.path.join(OUT, "scan-wifi.png")
            info.value.save_as(wifi_path)
            ok(decode_file(wifi_path) == wifi,
               "wifi: scanned %r, expected %r" % (decode_file(wifi_path), wifi))

            # ---- 4. a vCard, as the SVG on screen
            page.select_option("#payloadKind", "vcard")
            page.wait_for_timeout(250)
            set_field(page, "#contactName", "Mira Chen")
            set_field(page, "#contactOrg", "Northline Studio")
            card = page.evaluate("""() => LinkCore.payload('vcard', {
                contactName: document.getElementById('contactName').value,
                contactOrg: document.getElementById('contactOrg').value})""")["text"]
            shot = os.path.join(OUT, "scan-vcard.png")
            page.locator("#qrPreview").screenshot(path=shot)
            ok(decode_file(shot) == card, "vcard: the code on screen does not decode to the card")

            # ---- 5. a long link at the highest error correction still scans
            page.select_option("#payloadKind", "text")
            page.wait_for_timeout(200)
            long_text = ("https://example.com/reports/session-source-medium-and-campaign?"
                         + "&".join("utm_parameter_%02d=%s" % (i, "value" * 3) for i in range(12)))
            set_field(page, "#qrText", long_text)
            page.select_option("#eccSelect", "H")
            page.wait_for_timeout(350)
            with page.expect_download() as info:
                page.click("#downloadPngBtn")
            long_path = os.path.join(OUT, "scan-long.png")
            info.value.save_as(long_path)
            ok(decode_file(long_path) == long_text,
               "long: the dense code does not decode (version %s)" % page.inner_text("#kpiVersion"))

            # ---- 6. a custom colour pair still scans
            set_field(page, "#qrText", "https://example.com/colour-test")
            page.select_option("#eccSelect", "M")
            set_field(page, "#darkColor", "#0b2f24")
            set_field(page, "#lightColor", "#f7f6f2")
            page.wait_for_timeout(300)
            with page.expect_download() as info:
                page.click("#downloadPngBtn")
            colour_path = os.path.join(OUT, "scan-colour.png")
            info.value.save_as(colour_path)
            ok(decode_file(colour_path) == "https://example.com/colour-test",
               "colour: the dark green code does not decode")

            context.close()
            browser.close()
    finally:
        shutdown()

    print("scan: %d checks, %d failed" % (checks, len(problems)))
    for message in problems:
        print("  ✗", message)
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
