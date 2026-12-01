# Third-party notices — PDF Studio

The site's own HTML, CSS and JavaScript are part of the `wlalsrb1109-ctrl.github.io`
repository. It bundles the following open-source libraries, served from
`assets/vendor/` on this domain (no third-party CDN is used at runtime):

| Library | Version | Licence | Copyright | File |
| --- | --- | --- | --- | --- |
| [pdf-lib](https://pdf-lib.js.org/) | 1.17.1 | MIT | © 2019 Andrew Dillon | `pdf-lib.min.js`, `LICENSE-pdf-lib.md` |
| [pdf.js](https://mozilla.github.io/pdf.js/) | 3.11.174 | Apache License 2.0 | © Mozilla Foundation and contributors | `pdf.min.js`, `pdf.worker.min.js`, `LICENSE-pdfjs.txt` |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.2 | MIT | © 2023 Arjun Barrett | `fflate.min.js`, `LICENSE-fflate.txt` |

The full licence text of each library is included in the `assets/vendor/`
folder next to its build. Where the minified build keeps its own licence header,
that header is left intact.

pdf.js is distributed under the Apache License, Version 2.0; a copy is included
at `assets/vendor/LICENSE-pdfjs.txt`. The minified builds are unmodified
upstream artefacts.

No library receives or transmits the files a visitor opens: they run inside the
page, in the visitor's browser.
