# Resume Lens — ATS resume checker

Free, browser-only checker that compares a resume with a job ad and reports:

- the ad's terms, split into required and preferred, with per-term presence and the
  section each one was found in;
- parsing problems a pasted resume reveals (contact block, standard headings, one
  date format, table and spacer symptoms, symbols);
- reading problems (quantified bullets, weak verbs, bullet length, first person,
  overall length);
- a weighted score whose four components are shown separately, and a fix list.

Nothing is uploaded and nothing is stored: both texts live in the textareas and the
report is recomputed on each run.

## Files

| Path | What it is |
|---|---|
| `index.html` | the checker page |
| `guide.html` | how a parse works, what breaks it, and the 20-minute tailoring routine |
| `about.html`, `privacy.html`, `terms.html`, `404.html` | site pages |
| `assets/js/ats-core.js` | the engine: normalisation, sections, vocabulary, matching, checks, scoring |
| `assets/js/ats-app.js` | DOM wiring only |
| `assets/js/site.js`, `assets/js/config.js` | shared page behaviour, ad slots, kit URL |
| `assets/css/site.css` | the design system shared with the other tools |
| `assets/css/studio.css` | this tool's components |
| `tools/test_core.py` | unit tests for the engine, run in Chromium |
| `tools/test_ui.py` | browser tests at 390 px and 1440 px |
| `tools/validate.py` | static checks: meta tags, internal links, sitemap, copy rules |
| `tools/generate_og.py` | renders `assets/img/og-resume-lens.png` |

## Tests

```
python3 ats-resume-checker/tools/test_core.py
python3 ats-resume-checker/tools/test_ui.py
python3 ats-resume-checker/tools/validate.py
```

The harness serves the repository and drives the real files; no build step. If
Playwright's Chromium cannot start in a minimal container, set `CHROME_BIN` and
`EXTRA_LIBS` as described in `tools/_harness.py`.

## The score

`55% keyword coverage + 10% title match + 20% parsing and layout + 15% reading`,
with each component shown in the report. An ad shorter than 120 words cannot support
a keyword score, so the page falls back to format checks only. The vocabulary is a
curated list (about 200 canonical terms with synonyms) plus two-word phrases the ad
repeats, filtered against a stop list and a list of generic business words.

## Editing the vocabulary

`LEXICON` in `ats-core.js` is an array of `{ t, a }`: the label shown and its aliases.
Aliases are matched on word boundaries after the text is folded to lowercase and
separators are normalised, so `sql` does not match `mysql`. Add a term with its
plural or spelled-out variant; run `test_core.py` afterwards.
