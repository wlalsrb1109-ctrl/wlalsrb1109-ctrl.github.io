# Third-party notices — Image Toolkit

The site's own HTML, CSS and JavaScript are part of the `wlalsrb1109-ctrl.github.io`
repository. It bundles the following open-source libraries, served from
`assets/vendor/` on this domain (no third-party CDN is used at runtime):

| Library | Version | Licence | Copyright | File |
| --- | --- | --- | --- | --- |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.2 | MIT | © 2023 Arjun Barrett | `fflate.min.js`, `LICENSE-fflate.txt` |
| [heic2any](https://github.com/alexcorvi/heic2any) | 0.0.4 | MIT | © Alex Corvi | `heic2any.min.js`, `LICENSE-heic2any.md` |

The full licence text of each library is included in the `assets/vendor/`
folder next to its build. `heic2any` is loaded lazily, only when a HEIC file is
added, and runs entirely in the visitor's browser.

Image decoding and encoding is done by the browser's own canvas API; no image
processing library receives the visitor's files.
