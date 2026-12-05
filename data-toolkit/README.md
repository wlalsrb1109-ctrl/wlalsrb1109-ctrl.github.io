# Data Bench — JSON ⇄ CSV converter and JSON formatter

A static, browser-only data converter published at
<https://wlalsrb1109-ctrl.github.io/data-toolkit/>.

Everything happens in the tab: an array of JSON objects becomes a CSV table with
one row per item and dotted columns for nested objects; CSV is parsed by an
RFC 4180 state machine and turned into JSON or JSON Lines; a broken file is
reported with its line and column. Nothing is uploaded, and the optional draft
stays in the visitor's own local storage.

## Layout

    index.html                 the tool, plus the page copy and FAQ
    guide.html                 nesting, quoting, types, encodings and failure modes
    about.html privacy.html terms.html 404.html
    assets/css/site.css        shared design system (same as the other tools)
    assets/css/studio.css      this tool's layout
    assets/js/config.js        site name, AdSense client and slot IDs
    assets/js/site.js          nav, year, ad slots, toast
    assets/js/data-core.js     parsing, conversion and formatting, as pure functions
    assets/js/data-app.js      DOM wiring only
    tools/test_core.py         unit tests for data-core.js (headless browser)
    tools/test_ui.py           renders the page at 390 px and 1440 px, drives the UI
    tools/validate.py          metadata, JSON-LD, links, ids, sitemap
    tools/generate_og.py       the 1200x630 OpenGraph image

## Rules the converter follows

- JSON arrays of objects become rows; the header is the union of every key, in
  first-seen order, so a missing key leaves a cell empty instead of shifting the row.
- Nested objects are flattened with dots (`address.city`); arrays stay as JSON
  text in one cell. Arrays are never split across rows.
- CSV output follows RFC 4180: quote when the field contains the delimiter, a
  quote or a line break, and double a quote inside a quoted field. UTF-8, CRLF.
- Delimiter detection counts `,` `;` `\t` `|` outside quotes in the first
  20,000 characters and picks the most consistent one.
- Types are inferred per column: a column is numeric only if every value is a
  plain, exactly representable number. `01234`, a 19-digit ID, `1.50` in a text
  column and dates stay text.
- JSON Lines (one value per line) is detected when plain JSON fails to parse.
- Input is capped at 4 MB and output at 8 MB, because the data lives in the tab.

## Tests

The page has no build step and no dependencies. The tests need Python with
Playwright and a Chromium binary; they are run from the repository root:

    python3 data-toolkit/tools/test_core.py
    python3 data-toolkit/tools/test_ui.py
    python3 data-toolkit/tools/validate.py

`test_ui.py` writes screenshots to `data-toolkit/tools/_out/` (git-ignored).
