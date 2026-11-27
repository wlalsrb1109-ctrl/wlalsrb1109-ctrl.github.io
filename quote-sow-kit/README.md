# Quote & SOW Kit

A free, browser-only generator that turns one freelance project into two matching
documents: a **priced quote** with a milestone payment schedule, and a **simple
statement of work** with deliverables, exclusions, revisions, milestones, fees, IP,
termination and signature lines.

- **Quote & SOW generator** (`index.html`) — one form, two documents, live A4/Letter
  preview, milestone schedule that always adds up to 100 %, ten currencies, print or
  save as PDF. State is kept in `localStorage`; nothing is uploaded.
- **Guide** (`guide.html`) — how to write a quote and a SOW: the eight clauses that
  prevent scope creep, milestone splits, and the wording for revisions and late payment.
- **Pro Freelancer Kit** (`pro.html`) — the $14 one-time bundle from the sister site
  (Excel invoice ledger, Word invoice template, 25-page pricing playbook, Notion pack),
  sold through Gumroad.

Everything is static HTML/CSS/JS. No build step, no framework, no server, no analytics,
no account.

Sister site: [Invoice & Rate Kit](https://wlalsrb1109-ctrl.github.io/freelance-invoice-kit/).

## Structure

```
index.html              quote + SOW generator (landing + tool)
guide.html              how to write a quote and a SOW
pro.html                Pro kit sales page
about.html  privacy.html  terms.html   404.html
sitemap.xml  robots.txt  .nojekyll
assets/css/site.css     shared design system + the SOW sheet
assets/js/config.js     ← the only file to edit for monetization
assets/js/calc.js       pure calculation engine (no DOM, unit-tested)
assets/js/quote.js      the generator UI
assets/js/app.js        nav, year, ad slots, Pro links, toast, copy
assets/js/pro.js        checkout wiring
assets/img/             favicon.svg, og-image.png
tools/                  validators, headless UI tests and the OG image generator
```

## Deploy (GitHub Pages)

Live at **https://wlalsrb1109-ctrl.github.io/quote-sow-kit/** — GitHub Pages
publishes the `gh-pages` branch (root); `main` carries the same tree.

```bash
bash tools/deploy.sh              # dry run: builds the export and prints what would ship
DRY_RUN=0 bash tools/deploy.sh    # push main + gh-pages, wait for HTTP 200
```

The export is a clean copy of the public files only (no tools cache, no draft pages),
committed on top of the remote branch so the history stays linear.

## Checks

```bash
python3 tools/test_calc.py    # calculation engine, QuickJS
python3 tools/test_ui.py      # the real index.html + quote.js in a DOM shim
python3 tools/validate.py     # meta tags, links, JSON-LD, ids used by the UI
```

The UI test drives the actual page: typing a project, adding lines and milestones,
breaking the 100 % total and repairing it, switching to the SOW, hiding a clause and
watching the section numbers follow, then checking the saved draft.
