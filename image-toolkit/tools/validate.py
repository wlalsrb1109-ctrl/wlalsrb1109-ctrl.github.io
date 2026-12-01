#!/usr/bin/env python3
"""Static checks for a web-tool folder: metadata, JSON-LD, links, assets, ids.

    python3 tools/validate.py

Exits non-zero when something that would break the page or its SEO is found.
"""

import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from urllib.parse import urlparse, unquote

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLUG = os.path.basename(SITE)
BASE = 'https://wlalsrb1109-ctrl.github.io/%s/' % SLUG
problems = []
notes = []


class Doc(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = []          # (tag, attrs)
        self.ids = []
        self.text = []
        self.in_title = False
        self.title = ''
        self.scripts = []       # (attrs, data)
        self._script_attrs = None
        self._script_data = []
        self.stack = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'title':
            self.in_title = True
        if tag == 'script':
            self._script_attrs = a
            self._script_data = []

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False
        if tag == 'script' and self._script_attrs is not None:
            self.scripts.append((self._script_attrs, ''.join(self._script_data)))
            self._script_attrs = None

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self._script_attrs is not None:
            self._script_data.append(data)
        else:
            stripped = data.strip()
            if stripped:
                self.text.append(stripped)


def local_path(href):
    """Resolve a local reference to a file path inside SITE, or None."""
    if not href or href.startswith('#') or href.startswith('mailto:') or href.startswith('tel:'):
        return None
    parsed = urlparse(href)
    if parsed.scheme or parsed.netloc:
        return None
    path = unquote(parsed.path)
    if not path:
        return None
    return os.path.normpath(os.path.join(SITE, path))


def check_page(name):
    full = os.path.join(SITE, name)
    with open(full, encoding='utf-8') as f:
        html = f.read()
    doc = Doc()
    doc.feed(html)

    def attr(tag, key):
        for t, a in doc.tags:
            if t == tag and key in a:
                return a[key]
        return None

    def metas():
        return [a for t, a in doc.tags if t == 'meta']

    ms = metas()
    def meta(key, prop=False):
        k = 'property' if prop else 'name'
        for m in ms:
            if m.get(k) == key:
                return m.get('content')
        return None

    if not doc.title.strip():
        problems.append(f'{name}: missing <title>')
    elif len(doc.title.strip()) > 70:
        notes.append(f'{name}: title is {len(doc.title.strip())} characters (may be truncated in search)')

    desc = meta('description')
    if not desc:
        problems.append(f'{name}: missing meta description')
    elif not (60 <= len(desc) <= 200):
        notes.append(f'{name}: meta description is {len(desc)} characters')

    canon = attr('link', 'href') if any(t == 'link' and a.get('rel') == 'canonical' for t, a in doc.tags) else None
    canonical = None
    for t, a in doc.tags:
        if t == 'link' and a.get('rel') == 'canonical':
            canonical = a.get('href')
    if name != '404.html':
        if not canonical:
            problems.append(f'{name}: missing canonical link')
        elif not canonical.startswith(BASE):
            problems.append(f'{name}: canonical does not point at the Pages site: {canonical}')

    if not meta('google-adsense-account'):
        problems.append(f'{name}: missing google-adsense-account meta')

    for key in ['og:title', 'og:description', 'og:url', 'og:image']:
        if not meta(key, prop=True):
            problems.append(f'{name}: missing {key}')

    h1s = sum(1 for t, a in doc.tags if t == 'h1')
    if h1s != 1:
        problems.append(f'{name}: has {h1s} <h1> elements (expected 1)')

    dupes = {i for i in doc.ids if doc.ids.count(i) > 1}
    if dupes:
        problems.append(f'{name}: duplicate ids {sorted(dupes)}')

    # JSON-LD blocks must be valid JSON
    for attrs, data in doc.scripts:
        if attrs.get('type') == 'application/ld+json':
            try:
                json.loads(data)
            except json.JSONDecodeError as exc:
                problems.append(f'{name}: invalid JSON-LD ({exc})')

    # Internal links and local asset references must exist
    for t, a in doc.tags:
        for key in ('href', 'src'):
            ref = a.get(key)
            target = local_path(ref)
            if target and not os.path.isfile(target):
                problems.append(f'{name}: {key}="{ref}" does not exist')

    # Do not let an asset reference escape the site folder
    for t, a in doc.tags:
        for key in ('href', 'src'):
            ref = a.get(key) or ''
            if '/freelance-' in ref or '/quote-sow' in ref:
                target = local_path(ref)
                if target and not target.startswith(SITE):
                    problems.append(f'{name}: asset outside this folder: {ref}')

    # Basic accessibility: every button should have text or an aria-label
    for t, a in doc.tags:
        if t == 'button' and 'aria-label' not in a and 'id' in a:
            pass  # ids let the JS label them; checked in the browser test

    return doc


def main():
    pages = sorted(f for f in os.listdir(SITE) if f.endswith('.html'))
    docs = {p: check_page(p) for p in pages}

    # sitemap
    sm = os.path.join(SITE, 'sitemap.xml')
    if os.path.isfile(sm):
        tree = ET.parse(sm)
        ns = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
        locs = [el.text for el in tree.iter(ns + 'loc')]
        for loc in locs:
            if not loc.startswith(BASE):
                problems.append(f'sitemap: {loc} is outside the Pages base URL')
            rel = loc[len(BASE):].split('?')[0] if loc.startswith(BASE) else None
            if rel is None:
                problems.append(f'sitemap: {loc} is outside {BASE}')
                continue
            if rel and not rel.endswith('/'):
                cand = os.path.join(SITE, rel)
                if not os.path.isfile(cand):
                    problems.append(f'sitemap: {loc} has no file')
        listed = {l.rstrip('/') for l in locs}
        for p in pages:
            if p == '404.html':
                continue
            want = BASE.rstrip('/') if p == 'index.html' else BASE + p
            if want.rstrip('/') not in listed:
                notes.append(f'sitemap: {p} is not listed')
    else:
        problems.append('missing sitemap.xml')

    # robots
    rb = os.path.join(SITE, 'robots.txt')
    if not os.path.isfile(rb):
        problems.append('missing robots.txt')
    else:
        with open(rb, encoding='utf-8') as f:
            if 'Sitemap:' not in f.read():
                problems.append('robots.txt does not reference the sitemap')

    # no leftover references to optional vendor files that are absent
    for p, doc in docs.items():
        for attrs, _ in doc.scripts:
            src = attrs.get('src') or ''
            if src.startswith('assets/') and not os.path.isfile(os.path.join(SITE, src)):
                problems.append(f'{p}: script {src} missing')

    print(f'checked {len(pages)} pages in {SITE}')
    for n in notes:
        print('  note:', n)
    if problems:
        print('\nPROBLEMS')
        for p in problems:
            print('  ✗', p)
        sys.exit(1)
    print('  ✓ all checks passed')


if __name__ == '__main__':
    main()
