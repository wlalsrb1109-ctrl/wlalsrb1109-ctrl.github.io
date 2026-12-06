#!/usr/bin/env python3
"""Compare every matrix qr-core.js produces with an independent encoder.

    python3 link-studio/tools/test_qr_reference.py

The reference here is the Python `qrcode` package, a separate implementation of
the same standard. For every version (1–40) and every error-correction level,
one random payload is encoded in this page and in Python with the same mask
forced, and the two matrices must be identical module for module. That covers
the bit stream, the Reed–Solomon codewords, the block interleaving, the function
patterns, the format and version information, and the data placement — the parts
where a plausible-looking bug produces a code that will not scan.

Automatic version selection is compared too. Automatic *mask* selection is not
compared: the Python library scores its eight candidates with the format bits
blanked out, so its choice can differ on a tie. This page scores the finished
matrix instead, and test_core.py checks that the mask it picks really is the
lowest-scoring one.

Needs: pip install qrcode
"""
import os
import random
import string
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

try:
    import qrcode
    from qrcode.util import QRData, MODE_8BIT_BYTE, BIT_LIMIT_TABLE
except ImportError:  # pragma: no cover - the suite is optional
    print("qrcode is not installed: pip install qrcode")
    sys.exit(0)

QR_CORE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                       "assets", "js", "qr-core.js")
LEVEL = {
    "L": qrcode.constants.ERROR_CORRECT_L,
    "M": qrcode.constants.ERROR_CORRECT_M,
    "Q": qrcode.constants.ERROR_CORRECT_Q,
    "H": qrcode.constants.ERROR_CORRECT_H,
}
ALPHABET = string.ascii_letters + string.digits + ":/?&=%_.-~"


def reference(text, version, ecc, mask):
    code = qrcode.QRCode(version=version, error_correction=LEVEL[ecc],
                         box_size=1, border=0, mask_pattern=mask)
    code.add_data(QRData(text.encode("utf-8"), mode=MODE_8BIT_BYTE))
    code.make(fit=False)
    return ["".join("1" if cell else "0" for cell in row) for row in code.modules]


def capacity(version, ecc):
    bits = BIT_LIMIT_TABLE[LEVEL[ecc]][version]
    return (bits - 4 - (8 if version <= 9 else 16)) // 8


def main():
    random.seed(8)
    cases = []
    for version in range(1, 41):
        for ecc in ("L", "M", "Q", "H"):
            limit = capacity(version, ecc)
            length = random.choice([1, max(1, limit // 3), limit])
            text = "".join(random.choice(ALPHABET) for _ in range(length))
            cases.append((text, version, ecc, random.randrange(8)))
    cases.append(("안녕하세요 QR 코드", 3, "Q", 0))
    cases.append(("Grüße aus Köln — café", 4, "H", 2))

    problems = []
    compared = 0
    fit_compared = 0

    with sync_playwright() as p:
        browser = _harness.launch(p)
        page = browser.new_page()
        page.set_content("<!doctype html><meta charset='utf-8'><title>qr</title>")
        page.add_script_tag(path=QR_CORE)

        for text, version, ecc, mask in cases:
            got = page.evaluate(
                """([t, v, e, m]) => {
                    const r = QRCore.encode(t, {version: v, ecc: e, mask: m});
                    return r.ok ? {v: r.version, rows: r.modules.map(row => Array.from(row).join(''))}
                                : {error: r.message};
                }""", [text, version, ecc, mask])
            if "error" in got:
                problems.append("v%d %s: the encoder refused a payload the reference fits (%s)"
                                % (version, ecc, got["error"]))
                continue
            want = reference(text, got["v"], ecc, mask)
            compared += 1
            if want != got["rows"]:
                first = next((i for i, (a, b) in enumerate(zip(want, got["rows"])) if a != b), 0)
                problems.append("v%d %s mask %d: row %d differs\n  ref  %s\n  page %s"
                                % (got["v"], ecc, mask, first, want[first], got["rows"][first]))

        # automatic version selection must match the reference's best fit
        for text, version, ecc, mask in cases[:80]:
            got = page.evaluate(
                """([t, e]) => {
                    const r = QRCore.encode(t, {ecc: e});
                    return r.ok ? r.version : null;
                }""", [text, ecc])
            code = qrcode.QRCode(error_correction=LEVEL[ecc], box_size=1, border=0)
            code.add_data(QRData(text.encode("utf-8"), mode=MODE_8BIT_BYTE))
            code.make(fit=True)
            fit_compared += 1
            if got != code.version:
                problems.append("auto version for %d bytes at %s: page %s, reference %s"
                                % (len(text.encode("utf-8")), ecc, got, code.version))

        browser.close()

    print("qr reference: %d matrices compared, %d version choices compared, %d problems"
          % (compared, fit_compared, len(problems)))
    for message in problems:
        print("  ✗", message)
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
