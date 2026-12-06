# Link Studio — UTM builder and QR code generator

A static, browser-only campaign tool published at
<https://wlalsrb1109-ctrl.github.io/link-studio/>.

Two halves that share one string:

1. **The link** — a destination plus the six campaign parameters GA4 documents
   (`utm_source`, `utm_medium`, `utm_campaign`, `utm_id`, `utm_term`,
   `utm_content`), written lowercase and percent-encoded once, with the
   destination's own query string and fragment kept. A check panel names what
   GA4 would ignore: a capital letter, a missing medium, a placeholder name, a
   duplicate parameter, an `http://` destination.
2. **The QR code** — an encoder written for this page, in `qr-core.js`: byte
   mode, versions 1–40, levels L/M/Q/H, all eight masks scored by the ISO/IEC
   18004 penalty rules. It encodes the campaign link, or plain text, an email,
   a phone number, an SMS, a Wi-Fi network or a vCard. Exports PNG (canvas) and
   SVG (pixels or millimetres for print).

Nothing is uploaded and there is no shortener: the code points at the
destination itself. Saved campaigns live in the visitor's local storage under
`linkstudio.campaigns.v1`.

## Layout

    index.html                 the builder, the checks, the content and FAQ
    guide.html                 what GA4 reads, encoding, channels, printing
    about.html privacy.html terms.html 404.html
    assets/css/site.css        shared design system (same as the other tools)
    assets/css/studio.css      this tool's layout
    assets/js/config.js        site name, AdSense client and slot IDs
    assets/js/site.js          nav, year, ad slots, toast
    assets/js/link-core.js     URL building, validation, payloads, storage
    assets/js/qr-core.js       QR encoder, SVG drawing, colour maths
    assets/js/link-app.js      DOM wiring only
    tools/test_core.py         unit tests for both cores (headless browser)
    tools/test_qr_reference.py QR matrices compared with an independent encoder
    tools/test_scan.py         the rendered PNG decoded again, end to end
    tools/test_ui.py           renders at 390 px and 1440 px, drives the UI
    tools/validate.py          metadata, JSON-LD, links, ids, sitemap
    tools/generate_og.py       the 1200x630 OpenGraph image

## Rules the builder follows

- Parameter names are written lowercase; values are lowercased when the switch
  is on. GA4 is case-sensitive, so the panel warns when a value has capitals.
- Values are percent-encoded once. Spaces become `%20` by default, or `_`/`-`.
- A destination without a scheme gets `https://`; anything that is not http(s)
  is refused.
- The destination's own parameters are kept, and its UTM parameters are
  rewritten rather than duplicated. A `#fragment` stays at the end.
- Empty fields are left out of the URL rather than written as empty parameters.
- The channel group shown is an estimate from the medium, not a GA4 result.

## QR rules

- Byte mode only, UTF-8, so any text encodes; the version is the smallest that
  fits, at the chosen error-correction level.
- The mask is chosen by scoring all eight against the standard penalty rules.
- Quiet zone default 4 modules; the panel warns below that, below 0.4 mm per
  module at the chosen print width, under 4.5:1 contrast, and on inverted or
  same-lightness colours.
- The SVG for print carries its width in millimetres, so it prints at the size
  the panel reports.

## Tests

The page has no build step and no dependencies. The tests need Python with
Playwright and a Chromium binary; they are run from the repository root:

    python3 link-studio/tools/test_core.py
    python3 link-studio/tools/test_qr_reference.py   # needs `pip install qrcode`
    python3 link-studio/tools/test_scan.py           # needs `pip install opencv-python-headless`
    python3 link-studio/tools/test_ui.py
    python3 link-studio/tools/validate.py

`test_ui.py` writes screenshots to `link-studio/tools/_out/` (git-ignored).
