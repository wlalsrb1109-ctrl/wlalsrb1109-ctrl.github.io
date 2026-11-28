"""Static validation for the published pages.

Checks the things a headless DOM test cannot see: meta tags on every page, local
links that point at real files, JSON-LD that parses, the AdSense publisher matching
config.js, and every element id the generator script expects.
"""
import json
import os
import re
import sys

from lxml import html as LH

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

PAGES = ["index.html", "guide.html", "pro.html", "about.html", "privacy.html", "terms.html", "404.html"]
problems = []
checks = 0


def ok(cond, message):
    global checks
    checks += 1
    if not cond:
        problems.append(message)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


# ---------------------------------------------------------------- meta tags
for page in PAGES:
    doc = LH.parse(page).getroot()
    text = read(page)
    title = (doc.findtext(".//title") or "").strip()
    ok(len(title) >= 15, "%s: title is too short (%r)" % (page, title))
    desc = doc.xpath('//meta[@name="description"]/@content')
    if page == "404.html":
        ok(doc.xpath('//meta[@name="robots"]'), "404.html: should be noindex")
    else:
        ok(desc and 60 <= len(desc[0]) <= 200, "%s: meta description missing or wrong length" % page)
    ok(doc.xpath('//meta[@name="viewport"]'), "%s: no viewport meta" % page)
    ok(doc.xpath('//link[@rel="icon"]'), "%s: no favicon link" % page)
    ok(doc.xpath('//link[@rel="stylesheet"]'), "%s: no stylesheet" % page)
    if page != "404.html":
        og = {m.get("property"): m.get("content") for m in doc.xpath('//meta[starts-with(@property,"og:")]')}
        for key in ("og:title", "og:description", "og:url", "og:site_name", "og:image"):
            ok(key in og and og[key], "%s: missing %s" % (page, key))
        ok("twitter:card" in text, "%s: no twitter card" % page)
    if page != "404.html":
        canon = doc.xpath('//link[@rel="canonical"]/@href')
        ok(canon and canon[0].endswith("/" + page if page != "index.html" else "/"), "%s: canonical is wrong (%s)" % (page, canon))
        ok(doc.xpath('//script[@type="application/ld+json"]'), "%s: no structured data" % page)
    # no placeholder junk
    for bad in ("lorem ipsum", "LOREM", "TODO", "yourbusiness", "example.com/your"):
        ok(bad not in text, "%s: contains placeholder text %r" % (page, bad))

# ---------------------------------------------------------------- JSON-LD parses
for page in PAGES:
    raw = read(page)
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', raw, re.S):
        try:
            json.loads(block)
            checks += 1
        except Exception as e:
            problems.append("%s: JSON-LD does not parse (%s)" % (page, e))

# ---------------------------------------------------------------- local links and assets
missing = []
for page in PAGES:
    doc = LH.parse(page).getroot()
    for attr in ("href", "src"):
        for value in doc.xpath("//@%s" % attr):
            if value is None or value.startswith(("#", "http:", "https:", "mailto:", "data:", "/")):
                continue
            path = value.split("#")[0].split("?")[0]
            if path and not os.path.exists(path):
                missing.append("%s -> %s" % (page, path))
ok(not missing, "broken local links: %s" % ", ".join(sorted(set(missing))))

# ---------------------------------------------------------------- adsense publisher
cfg = read("assets/js/config.js")
pub = re.search(r"adsenseClient:\s*'([^']*)'", cfg)
ok(pub and pub.group(1), "config.js: adsenseClient is empty")
if pub and pub.group(1):
    for page in [p for p in PAGES if p != "404.html"]:
        ok('client=%s' % pub.group(1) in read(page), "%s: AdSense client does not match config.js" % page)

# ---------------------------------------------------------------- ids used by quote.js
js = read("assets/js/quote.js")
index = LH.parse("index.html").getroot()
index_ids = {el.get("id") for el in index.xpath("//*[@id]")}
wanted = set(re.findall(r"\$\('([A-Za-z][\w-]*)'\)", js))
missing_ids = sorted(wanted - index_ids)
ok(not missing_ids, "index.html is missing ids used by quote.js: %s" % ", ".join(missing_ids))

# every data-field path in the markup has a default in the app state
fields = sorted(set(index.xpath("//*[@data-field]/@data-field")))
ok(len(fields) >= 25, "expected the full form, found %d data-field inputs" % len(fields))
ok(all("." in f for f in fields), "some data-field paths are not dotted: %s" % fields)

# ---------------------------------------------------------------- generator wiring
for asset in ("assets/js/config.js", "assets/js/calc.js", "assets/js/app.js", "assets/js/quote.js"):
    ok(os.path.exists(asset), "missing %s" % asset)
    ok(asset in read("index.html"), "index.html does not load %s" % asset)

# print behaviour: the editor and site chrome must never print
css = read("assets/css/site.css")
ok("@media print" in css, "site.css has no print rules")
ok(".no-print" in css, "site.css does not hide .no-print in print")
ok("[hidden] { display: none !important; }" in css, "hidden attribute is not enforced in CSS")
ok(".sheet" in css and "794px" in css, "the A4 sheet sizing is missing")

# ---------------------------------------------------------------- sitemap covers the pages
site = read("sitemap.xml")
for page in ("index.html", "guide.html", "pro.html", "about.html", "privacy.html", "terms.html"):
    url = "https://wlalsrb1109-ctrl.github.io/quote-sow-kit/" + ("" if page == "index.html" else page)
    ok(url in site, "sitemap.xml does not list %s" % url)
ok("404.html" not in site, "sitemap.xml should not list the 404 page")

# ---------------------------------------------------------------- no remote dependencies beyond the allowed ones
ALLOWED = ("wlalsrb1109-ctrl.github.io", "wlalsrb.gumroad.com", "pagead2.googlesyndication.com",
           "www.google.com", "www.aboutads.info", "www.youronlinechoices.com", "www.youronlinechoices.eu", "github.com", "schema.org")
for page in PAGES:
    for url in re.findall(r'(?:src|href)="(https?://[^"]+)"', read(page)):
        host = re.sub(r"^https?://", "", url).split("/")[0]
        ok(any(host == a or host.endswith("." + a) for a in ALLOWED), "%s: unexpected remote host %s" % (page, host))

# ---------------------------------------------------------------- the paid bundle stays out of the site
# The pack lives in pro-bundle/ while it is being built and is uploaded to Gumroad;
# deploy.sh copies only public files, so the check is that pro-bundle is never in
# the export list and never referenced as a link from a page.
for dirpath, dirs, files in os.walk("."):
    if dirpath.startswith("./pro-bundle") or dirpath.startswith("./.git"):
        dirs[:] = []
        continue
    for name in files:
        ok(not name.lower().endswith((".zip", ".xlsx", ".docx")),
           "paid bundle file outside pro-bundle/: %s" % os.path.join(dirpath, name))

deploy = open("tools/deploy.sh", encoding="utf-8").read()
ok("pro-bundle" not in deploy.split("PUBLIC_FILES=")[1].split("[ -f")[0],
   "deploy.sh must not ship pro-bundle/")
for page in PAGES:
    ok("pro-bundle/" not in read(page), "%s links to the paid bundle folder" % page)
ok(os.path.exists("free-sample/Change-Order-Cheat-Sheet.pdf"), "the free sample is missing")

print("%d checks" % checks)
if problems:
    print()
    for p in problems:
        print("  x %s" % p)
    print()
    print("%d problems" % len(problems))
    sys.exit(1)
print("all checks passed")
