# Image Toolkit

A free, browser-only image tool: **bulk compress**, **resize** and **convert**
JPG, PNG, WebP and HEIC photos, with per-file savings and a ZIP download. No
upload, no account, no watermark.

Live: https://wlalsrb1109-ctrl.github.io/image-toolkit/

- `index.html` — the tool
- `guide.html` — how to compress an image without ruining it
- `about.html`, `privacy.html`, `terms.html`, `404.html`
- `assets/js/image-core.js` — size maths, naming and totals (no DOM, unit-tested)
- `assets/js/image-app.js` — the UI, canvas pipeline and ZIP download
- `assets/vendor/` — fflate 0.8.2 (MIT), heic2any 0.0.4 (MIT, lazy-loaded)
- `tools/` — unit tests, headless browser tests, test fixtures

## Test

```bash
NODE_PATH=../testenv/node_modules node tools/test_core.js
NODE_PATH=../testenv/node_modules node tools/test_ui.js   # needs puppeteer + Chrome
```

`tools/validate.py` checks the HTML, JSON-LD, links and asset references.

The fixtures in `tools/assets/` are generated images. To exercise the HEIC path,
drop any `.heic` photo in as `tools/assets/sample.heic`; the browser test runs
that step only when the file is present.

## Deploy

Static files on GitHub Pages, served from the `image-toolkit/` folder of the
`wlalsrb1109-ctrl.github.io` repository. No build step.
