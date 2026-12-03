# Text Studio — word counter, readability and resume match

A static, browser-only text tool published at
<https://wlalsrb1109-ctrl.github.io/word-counter/>.

Everything is computed in the tab: word and character counts, sentences,
paragraphs, reading and speaking time, Flesch reading ease, Flesch-Kincaid
grade, Gunning Fog, platform character limits, mechanical writing checks,
word frequency, and a comparison of a resume's vocabulary with a job ad.
Nothing is uploaded; the optional draft stays in the visitor's own local
storage.

## Layout

    index.html                 the tool, plus the page copy and FAQ
    guide.html                 what each count means and where the limits apply
    about.html privacy.html terms.html 404.html
    assets/css/site.css        shared design system (same as the other tools)
    assets/css/counter.css     this tool's layout
    assets/js/config.js        site name, AdSense client and slot IDs
    assets/js/site.js          nav, year, ad slots, toast
    assets/js/text-core.js     every calculation, as pure functions
    assets/js/text-app.js      DOM wiring only
    tools/test_core.py         unit tests for text-core.js (headless browser)
    tools/test_ui.py           renders the page at 390 px and 1440 px, drives the UI
    tools/validate.py          metadata, JSON-LD, links, ids, sitemap

## Rules the counter follows

- A word is a run of letters and digits; an apostrophe or hyphen inside keeps
  it one word (`don't`, `well-known`, `COVID-19`).
- Numbers are words (`2026` is one).
- Chinese and Japanese have no spaces, so each Han, Hiragana or Katakana
  character counts as one word. Korean is space-delimited and counts per word.
- Characters are Unicode code points, so an emoji is one character.
- Sentences are split on `.`, `!`, `?` and `…` at a word boundary, with common
  abbreviations (`Dr.`, `e.g.`, `etc.`) and single initials protected.

## Tests

The page has no build step and no dependencies. The tests need Python with
Playwright and a Chromium binary; they are run from the repository root:

    python3 word-counter/tools/test_core.py
    python3 word-counter/tools/test_ui.py
    python3 word-counter/tools/validate.py

`test_ui.py` writes screenshots to `word-counter/tools/_out/` (git-ignored).
