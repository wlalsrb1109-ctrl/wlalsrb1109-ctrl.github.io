#!/usr/bin/env python3
"""Static checks for the Meeting Meter pages.

    python3 meeting-cost-calculator/tools/validate.py

Catches the things a browser test does not: a missing canonical, a duplicate h1,
an internal link to a file that does not exist, a JSON-LD block that does not
parse, a page missing from sitemap.xml, and copy that should not ship.
"""
import json
import os
import sys
from html.parser import HTMLParser

from bs4 import BeautifulSoup

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://wlalsrb1109-ctrl.github.io/meeting-cost-calculator/"
PAGES = ["index.html", "guide.html", "about.html", "privacy.html", "terms.html", "404.html"]

problems = []


def fail(msg):
    problems.append(msg)


class TagCheck(HTMLParser):
    def __init__(self):
        super().__init__()
        self.h1 = 0

    def handle_starttag(self, tag, attrs):
        if tag == "h1":
            self.h1 += 1


def check_page(name):
    path = os.path.join(ROOT, name)
    html = open(path, encoding="utf-8").read()
    soup = BeautifulSoup(html, "html.parser")

    title = soup.title.get_text(strip=True) if soup.title else ""
    if not title:
        fail("%s: no <title>" % name)
    elif len(title) > 70:
        fail("%s: title is %d characters (>70): %s" % (name, len(title), title))

    desc = soup.find("meta", attrs={"name": "description"})
    if not desc:
        fail("%s: no meta description" % name)
    elif not 70 <= len(desc.get("content", "")) <= 200:
        fail("%s: description is %d characters (want 70-200)" % (name, len(desc.get("content", ""))))

    canonical = soup.find("link", rel="canonical")
    if not canonical:
        fail("%s: no canonical link" % name)
    elif canonical.get("href") != BASE + ("" if name == "index.html" else name):
        fail("%s: canonical is %s" % (name, canonical.get("href")))

    if not soup.find("meta", attrs={"name": "viewport"}):
        fail("%s: no viewport meta" % name)

    parser = TagCheck()
    parser.feed(html)
    if parser.h1 != 1:
        fail("%s: %d h1 elements (want 1)" % (name, parser.h1))

    if name not in ("404.html",) and not soup.find("meta", attrs={"name": "google-adsense-account"}):
        fail("%s: no AdSense account meta" % name)

    # internal links and assets must exist
    for tag, attr in (("a", "href"), ("link", "href"), ("script", "src"), ("img", "src")):
        for node in soup.find_all(tag):
            ref = node.get(attr)
            if not ref:
                continue
            if ref.startswith(("http://", "https://", "#", "mailto:", "data:")):
                if ref.startswith("http://"):
                    fail("%s: insecure absolute URL %s" % (name, ref))
                continue
            target = os.path.normpath(os.path.join(ROOT, ref.split("#")[0].split("?")[0]))
            if not os.path.exists(target):
                fail("%s: %s points at a missing file: %s" % (name, tag, ref))

    # structured data must parse
    for script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        try:
            json.loads(script.string or "")
        except Exception as exc:  # noqa: BLE001
            fail("%s: JSON-LD does not parse (%s)" % (name, exc))

    # copy that should not ship
    for bad in ("TODO", "Lorem ipsum", "lorem ipsum", "XXX", "{{"):
        if bad in html:
            fail("%s: contains placeholder text %r" % (name, bad))

    # no placeholder figures left in the copy
    for bad in ("$0.00 booked", "— booked", "undefined", "NaN"):
        if bad in html:
            fail("%s: contains %r" % (name, bad))


def check_sitemap():
    xml = open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8").read()
    for name in PAGES:
        if name == "404.html":
            continue
        url = BASE + ("" if name == "index.html" else name)
        if "<loc>%s</loc>" % url not in xml:
            fail("sitemap.xml: missing %s" % url)
    if not xml.startswith("<?xml"):
        fail("sitemap.xml: no XML declaration")


def check_robots():
    text = open(os.path.join(ROOT, "robots.txt"), encoding="utf-8").read()
    if "Sitemap: " + BASE + "sitemap.xml" not in text:
        fail("robots.txt: does not point at the tool's sitemap")


def check_shared_files():
    for rel in ("assets/css/site.css", "assets/css/studio.css", "assets/js/meeting-core.js",
                "assets/js/meeting-app.js", "assets/js/site.js", "assets/js/config.js",
                "assets/img/favicon.svg", "assets/img/og-meeting-meter.png"):
        if not os.path.exists(os.path.join(ROOT, rel)):
            fail("missing %s" % rel)
    core = open(os.path.join(ROOT, "assets/js/meeting-core.js"), encoding="utf-8").read()
    if "fetch(" in core or "XMLHttpRequest" in core:
        fail("meeting-core.js: contains a network call")
    if "localStorage" in core or "sessionStorage" in core:
        fail("meeting-core.js: writes to storage")
    if "document." in core:
        fail("meeting-core.js: touches the DOM")
    app = open(os.path.join(ROOT, "assets/js/meeting-app.js"), encoding="utf-8").read()
    if "fetch(" in app or "XMLHttpRequest" in app:
        fail("meeting-app.js: contains a network call")
    if "eval(" in app or "new Function" in app:
        fail("meeting-app.js: evaluates strings as code")
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    if "onclick=" in html or "onerror=" in html:
        fail("index.html: inline event handler")
    if 'name="google-adsense-account"' not in html:
        fail("index.html: no AdSense account meta")
    if "ca-pub-2460413037129320" not in html:
        fail("index.html: the AdSense publisher is not the site's")
    if "adsbygoogle.js" not in html:
        fail("index.html: the AdSense script is missing")


def check_cross_links():
    """Every earlier tool must be reachable from this page, and this one from the hub."""
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    for other in ("/shift-pay-calculator/", "/ats-resume-checker/", "/freelance-invoice-kit/rate-calculator.html"):
        if other not in html:
            fail("index.html: no cross link to %s" % other)

    hub = os.path.join(ROOT, "..", "index.html")
    if not os.path.exists(hub):
        fail("root index.html: missing")
        return
    text = open(hub, encoding="utf-8").read()
    if "/meeting-cost-calculator/" not in text:
        fail("root index.html: the new tool is not linked from the hub")
    sitemap = open(os.path.join(ROOT, "..", "sitemap.xml"), encoding="utf-8").read()
    if "meeting-cost-calculator/" not in sitemap:
        fail("root sitemap.xml: the new tool is not listed")


def check_numbers():
    """The figures the copy quotes must be the figures the engine produces."""
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    # 8 x 62 x 1.35 = 669.60 an hour, 11.16 a minute, 34,819.20 a year at 52 weeks
    for figure in ("$669.60", "$11.16", "$34,819.20"):
        if figure not in html:
            fail("index.html: the worked example does not state %s" % figure)
    guide = open(os.path.join(ROOT, "guide.html"), encoding="utf-8").read()
    for figure in ("$669.60", "$11.16", "$34,819", "$35,100", "$13,894", "$1,716"):
        if figure not in guide:
            fail("guide.html: the table does not state %s" % figure)


def main():
    for name in PAGES:
        check_page(name)
    check_sitemap()
    check_robots()
    check_shared_files()
    check_cross_links()
    check_numbers()

    if problems:
        print("FAILED %d checks" % len(problems))
        for msg in problems:
            print("  - " + msg)
        return 1
    print("PASS static checks on %d pages" % len(PAGES))
    return 0


if __name__ == "__main__":
    sys.exit(main())
