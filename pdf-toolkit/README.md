# PDF Studio

A free, browser-only PDF tool: **merge**, **split**, **rotate**, **delete** and
**reorder** pages, and turn JPG / PNG / WebP photos into a PDF. No upload, no
account, no watermark, no page limit.

Live: https://wlalsrb1109-ctrl.github.io/pdf-toolkit/

**PDF Studio Pro** ($6/month or $54/year, 7-day free trial, sold through Polar)
adds PDF compression, page numbers/headers/footers, PDF→JPG/PNG and batch
processing. The free tools are unchanged and stay free.

- `index.html` — the tool (merge & arrange, split & extract, Pro tools)
- `pro.html` — plans, FAQ and licence-key activation
- `guide.html` — how to merge and split PDFs properly
- `about.html`, `privacy.html`, `terms.html`, `404.html`
- `assets/js/config.js` — site settings + the public Polar values (org ID, benefit ID, checkout links)
- `assets/js/pdf-core.js` — range parsing, page model and PDF assembly (pure + pdf-lib)
- `assets/js/pdf-app.js` — the UI, page grid and thumbnails
- `assets/js/pro-license.js` — Polar licence-key activate/validate/deactivate, 72 h offline grace
- `assets/js/pro-tools.js` — the four Pro tools and the licence UI
- `assets/vendor/` — pdf-lib 1.17.1 (MIT), pdf.js 3.11.174 (Apache-2.0), fflate 0.8.2 (MIT)
- `tools/` — unit tests, headless browser tests, test fixtures

## Test

```bash
NODE_PATH=../testenv/node_modules node tools/test_core.js
NODE_PATH=../testenv/node_modules node tools/test_ui.js          # needs puppeteer + Chrome
NODE_PATH=../testenv/node_modules node tools/test_pro_license.js  # licence logic, mocked Polar API
NODE_PATH=../testenv/node_modules node tools/test_pro_tools.js    # Pro helpers + page numbering
NODE_PATH=../testenv/node_modules node tools/test_pro_ui.js       # Pro UI end-to-end (mocked Polar API)
```

`tools/validate.py` checks the HTML, JSON-LD, links and asset references.

## Deploy

Static files on GitHub Pages, served from the `pdf-toolkit/` folder of the
`wlalsrb1109-ctrl.github.io` repository. No build step.
