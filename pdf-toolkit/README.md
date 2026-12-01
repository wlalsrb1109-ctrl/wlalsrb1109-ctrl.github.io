# PDF Studio

A free, browser-only PDF tool: **merge**, **split**, **rotate**, **delete** and
**reorder** pages, and turn JPG / PNG / WebP photos into a PDF. No upload, no
account, no watermark, no page limit.

Live: https://wlalsrb1109-ctrl.github.io/pdf-toolkit/

- `index.html` — the tool (merge & arrange, split & extract)
- `guide.html` — how to merge and split PDFs properly
- `about.html`, `privacy.html`, `terms.html`, `404.html`
- `assets/js/pdf-core.js` — range parsing, page model and PDF assembly (pure + pdf-lib)
- `assets/js/pdf-app.js` — the UI, page grid and thumbnails
- `assets/vendor/` — pdf-lib 1.17.1 (MIT), pdf.js 3.11.174 (Apache-2.0), fflate 0.8.2 (MIT)
- `tools/` — unit tests, headless browser tests, test fixtures

## Test

```bash
NODE_PATH=../testenv/node_modules node tools/test_core.js
NODE_PATH=../testenv/node_modules node tools/test_ui.js   # needs puppeteer + Chrome
```

`tools/validate.py` checks the HTML, JSON-LD, links and asset references.

## Deploy

Static files on GitHub Pages, served from the `pdf-toolkit/` folder of the
`wlalsrb1109-ctrl.github.io` repository. No build step.
