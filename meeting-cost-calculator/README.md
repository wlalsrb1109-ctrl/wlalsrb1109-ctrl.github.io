# Meeting Meter — meeting cost calculator and agenda timer

A free, browser-only tool that prices a meeting and keeps the price in front of the
room while it runs. Attendees × blended rate × overhead gives a cost per minute; the
meter counts it against a time-boxed agenda, warns when an item overruns, records when
each item actually closed, compares planned against actual, and prints minutes that
state what the meeting cost.

Nothing is uploaded. The arithmetic runs in the tab; the only thing kept is a draft of
the form in the visitor's own local storage.

## Files

| Path | What it is |
|---|---|
| `index.html` | the meter: the room, the agenda, the minutes and the running cost |
| `guide.html` | what a meeting really costs: the arithmetic, the overhead multiplier, four worked meetings, the five moves that cut the yearly figure |
| `about.html`, `privacy.html`, `terms.html`, `404.html` | site pages |
| `assets/js/meeting-core.js` | the engine: normalisation, cost per minute, agenda plan and marks, recurrence, warnings, minutes text |
| `assets/js/meeting-app.js` | the clock, the agenda editor, the draft, print, copy and download |
| `assets/js/site.js`, `assets/js/config.js` | shared page behaviour, ad slots, kit URL |
| `assets/css/site.css` | the design system shared with the other tools |
| `assets/css/studio.css` | layout and components for this tool, plus the print stylesheet |
| `tools/test_core.py` | unit tests for the engine, run in Chromium |
| `tools/test_ui.py` | browser tests at 390 px and 1440 px |
| `tools/validate.py` | static checks: meta tags, internal links, sitemap, copy rules, cross links |
| `tools/generate_og.py` | renders `assets/img/og-meeting-meter.png` |

## Tests

```
python3 meeting-cost-calculator/tools/test_core.py
python3 meeting-cost-calculator/tools/test_ui.py
python3 meeting-cost-calculator/tools/validate.py
```

The harness serves the repository and drives the real files; there is no build step.
If Playwright's Chromium cannot start in a minimal container, set `CHROME_BIN` and
`EXTRA_LIBS` as described in `tools/_harness.py`.

## The model

```
loaded rate   = blended hourly rate × overhead multiplier
room per hour = people × loaded rate
per minute    = room per hour ÷ 60
cost so far   = per minute × minutes elapsed
item cost     = per minute × the item's time box
a year        = cost × occurrences      (52 weekly, 26 fortnightly, 12 monthly, 250 working days)
```

An agenda is a list of time boxes. The clock says which box is open and how much of it
is left, or how far past it the meeting has run; the marks say when each box actually
closed. Actual minutes are attributed from the marks — a closed box owns the time
between the previous mark and its own, the open box owns everything since the last
mark — so the actual column always adds up to the clock and nothing is invented. The
schedule lag is the difference between the last mark and where the plan said that box
would end.

The meters and the minutes price a meeting twice: once on its own, and once per year at
the recurrence the visitor chose. When the clock has run, the yearly figure uses the
elapsed time; before it starts, the booked length. Person-hours follow the same basis,
so the two figures never disagree.

## Editing the presets

`PRESETS` in `meeting-core.js` holds four starting positions (`standup`, `client`,
`review`, `workshop`). Each is a flat object of form values, an agenda, and a note shown
under the chips. A new preset needs a key, a label, a note, every field of `DEFAULTS` and
an agenda; run `test_core.py` afterwards.
