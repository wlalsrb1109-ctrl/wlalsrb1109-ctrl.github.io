# Contract & NDA Kit

A free, browser-only generator for two documents a freelancer actually needs: a fourteen-clause
**services agreement** and a **mutual or one-way NDA**, written from one form and printed as A4 or
US Letter PDF.

Live: <https://wlalsrb1109-ctrl.github.io/freelance-contract-kit/>

- `index.html` — the generator (form, live A4 preview, print, copy, download as text)
- `guide.html` — the nine clauses that prevent most disputes
- `pro.html` — the $14 Quote & SOW Pro Pack (Gumroad), the paid companion
- `assets/js/contract-core.js` — the document engine: money, deposit split, clause text. No DOM.
- `assets/js/contract.js` — the form, preview, localStorage autosave
- `tools/` — tests and deploy. Nothing here ships as a dependency.

## Checks

```
python3 tools/test_core.py     # 55 unit checks on the document engine
python3 tools/test_ui.py       # 57 DOM checks against the real page and script
python3 tools/validate.py      # meta tags, links, JSON-LD, AdSense, wiring
python3 tools/generate_og.py   # rebuild assets/img/og-image.png
```

## Deploy

`bash tools/deploy.sh` runs the checks and prints what would ship; `DRY_RUN=0 bash tools/deploy.sh`
exports the public files into `quote-sow-kit`'s sibling folder in the root Pages repository, pushes
`main`, and waits for the live URL to answer 200.

## Licence

Content and code © the site owner. Templates are business templates, not legal advice.
