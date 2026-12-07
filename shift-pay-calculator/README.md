# Shift Pay — shift, overtime and night pay calculator

A free, browser-only calculator that turns a shift worker's week into the lines a
payslip uses: regular hours, overtime, night premium, holiday hours, paid breaks and
the Korean weekly holiday allowance — then into a day, a week, a month and a year,
gross and net, on a printable payslip.

Nothing is uploaded. The arithmetic runs in the tab; the only thing kept is a draft
of the form in the visitor's own local storage.

## Files

| Path | What it is |
|---|---|
| `index.html` | the calculator |
| `guide.html` | how each line is calculated: Korea, US, UK, a worked week, seven payslip checks |
| `about.html`, `privacy.html`, `terms.html`, `404.html` | site pages |
| `assets/js/shift-core.js` | the engine: normalisation, six lines, month/year, deductions, warnings, text export |
| `assets/js/shift-app.js` | DOM wiring, draft, print and copy |
| `assets/js/site.js`, `assets/js/config.js` | shared page behaviour, ad slots, kit URL |
| `assets/css/site.css` | the design system shared with the other tools |
| `assets/css/studio.css` | layout and components for this tool, plus the print stylesheet |
| `tools/test_core.py` | unit tests for the engine, run in Chromium |
| `tools/test_ui.py` | browser tests at 390 px and 1440 px |
| `tools/validate.py` | static checks: meta tags, internal links, sitemap, copy rules |
| `tools/generate_og.py` | renders `assets/img/og-shift-pay.png` |

## Tests

```
python3 shift-pay-calculator/tools/test_core.py
python3 shift-pay-calculator/tools/test_ui.py
python3 shift-pay-calculator/tools/validate.py
```

The harness serves the repository and drives the real files; there is no build step.
If Playwright's Chromium cannot start in a minimal container, set `CHROME_BIN` and
`EXTRA_LIBS` as described in `tools/_harness.py`.

## The model

```
week  = rate × regular
      + rate × overtime × otMultiplier
      + rate × nightPremium × nightHours          (night hours are already counted above)
      + rate × holidayMultiplier × holidayHours
      + rate × paidBreakHours
      + rate × weeklyHolidayHours                 (Korea, 15 h or more, 8 h pro rata)

month = week × 52 ÷ 12         year = week × 52
net   = month × (1 − social − tax − other)
```

Night hours are a subset of the hours worked: the engine adds the premium only, so a
night shift is never counted twice. The weekly holiday allowance is eight hours at a
full 40-hour week, proportional between 15 and 40 hours, and zero below 15.

A salary basis divides the monthly salary by an editable number of hours — 209 for a
40-hour Korean month (40 + 8) × 52 ÷ 12, 173.33 for a plain 40-hour month.

## Editing the presets

`PRESETS` in `shift-core.js` holds four starting positions (`global`, `kr`, `us`,
`uk`). Each is a flat object of form values plus a note shown under the chips. A new
preset needs a key, a label, a note and every field of `DEFAULTS`; run `test_core.py`
afterwards.
